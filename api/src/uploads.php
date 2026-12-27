<?php
declare(strict_types=1);

// Photo uploads (problem reports, restaurant covers). Nothing the browser says about a file is
// trusted: the real content type is read from the bytes, the size and pixel count are limited
// before decoding, and every photo is decoded and saved again as a fresh JPEG. Re-encoding drops
// anything hidden in the file (a "polyglot" that is also a script) and all metadata, including
// the GPS position phones store. Files get random names and live outside the web root.

const UPLOAD_DIR = '/var/www/uploads';
const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
const UPLOAD_MAX_PIXELS = 40_000_000;
const UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const UPLOAD_NAME_PATTERN = '/^[a-f0-9]{32}\.jpg$/';

final class UploadError extends RuntimeException
{
}

// $_FILES[$field] as a list of single files, whether one or several were sent.
function uploaded_files(string $field): array
{
    $files = $_FILES[$field] ?? null;
    if (!is_array($files) || !isset($files['error'])) {
        return [];
    }
    if (!is_array($files['error'])) {
        return $files['error'] === UPLOAD_ERR_NO_FILE ? [] : [$files];
    }
    $list = [];
    foreach (array_keys($files['error']) as $i) {
        if ($files['error'][$i] === UPLOAD_ERR_NO_FILE) {
            continue;
        }
        $list[] = [
            'name'     => $files['name'][$i],
            'tmp_name' => $files['tmp_name'][$i],
            'size'     => $files['size'][$i],
            'error'    => $files['error'][$i],
        ];
    }
    return $list;
}

// Validates, re-encodes and stores one photo in UPLOAD_DIR/$folder. Returns the new file name.
function store_photo(array $file, string $folder, int $maxSide): string
{
    if ($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE) {
        throw new UploadError('Each photo can be up to 5 MB.');
    }
    if ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
        throw new UploadError('The photo could not be uploaded. Please try again.');
    }
    if ($file['size'] > UPLOAD_MAX_BYTES) {
        throw new UploadError('Each photo can be up to 5 MB.');
    }

    $type = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
    if (!in_array($type, UPLOAD_TYPES, true)) {
        throw new UploadError('Photos must be JPEG, PNG or WebP images.');
    }
    // Width and height come from the header, before decoding, so a tiny file that claims to be
    // enormous (a "decompression bomb") is refused without using up memory.
    $size = getimagesize($file['tmp_name']);
    if ($size === false || $size[0] < 1 || $size[1] < 1 || $size[0] * $size[1] > UPLOAD_MAX_PIXELS) {
        throw new UploadError('That image is too large or damaged.');
    }

    $image = imagecreatefromstring((string) file_get_contents($file['tmp_name']));
    if ($image === false) {
        throw new UploadError('That image is too large or damaged.');
    }

    // Phones store "rotate me" in EXIF instead of turning the pixels; apply it before EXIF is dropped.
    if ($type === 'image/jpeg' && function_exists('exif_read_data')) {
        $exif = @exif_read_data($file['tmp_name']);
        $rotations = [3 => 180, 6 => 270, 8 => 90];
        $orientation = is_array($exif) ? (int) ($exif['Orientation'] ?? 1) : 1;
        if (isset($rotations[$orientation])) {
            $rotated = imagerotate($image, $rotations[$orientation], 0);
            if ($rotated !== false) {
                $image = $rotated;
            }
        }
    }

    $width = imagesx($image);
    $height = imagesy($image);
    if (max($width, $height) > $maxSide) {
        $scale = $maxSide / max($width, $height);
        $scaled = imagescale($image, max(1, (int) round($width * $scale)), max(1, (int) round($height * $scale)));
        if ($scaled !== false) {
            $image = $scaled;
        }
    }

    // A transparent PNG would turn black as JPEG, so it is laid on white first.
    $canvas = imagecreatetruecolor(imagesx($image), imagesy($image));
    imagefill($canvas, 0, 0, imagecolorallocate($canvas, 255, 255, 255));
    imagecopy($canvas, $image, 0, 0, 0, 0, imagesx($image), imagesy($image));

    $dir = UPLOAD_DIR . '/' . $folder;
    if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
        throw new RuntimeException('Upload folder missing');
    }
    $name = bin2hex(random_bytes(16)) . '.jpg';
    $temp = $dir . '/.' . $name;
    if (!imagejpeg($canvas, $temp, 82) || !rename($temp, $dir . '/' . $name)) {
        @unlink($temp);
        throw new RuntimeException('Could not save the photo');
    }
    chmod($dir . '/' . $name, 0640);
    return $name;
}

function delete_photo(string $folder, string $name): void
{
    if (preg_match(UPLOAD_NAME_PATTERN, $name) === 1) {
        @unlink(UPLOAD_DIR . '/' . $folder . '/' . $name);
    }
}

// Sends a stored photo. The name is checked against the pattern, so no path can be smuggled in.
function send_photo(string $folder, string $name, bool $public): never
{
    $path = UPLOAD_DIR . '/' . $folder . '/' . $name;
    if (preg_match(UPLOAD_NAME_PATTERN, $name) !== 1 || !is_file($path)) {
        json_response(['error' => 'Not found'], 404);
    }
    header('Content-Type: image/jpeg');
    header('Content-Length: ' . filesize($path));
    header('X-Content-Type-Options: nosniff');
    header('Content-Disposition: inline; filename="photo.jpg"');
    // Names are random and never reused, so a public cover can be cached for a long time.
    header($public ? 'Cache-Control: public, max-age=31536000, immutable' : 'Cache-Control: private, max-age=3600');
    readfile($path);
    exit;
}