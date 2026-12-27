<?php
declare(strict_types=1);

// POST /api/merchant/restaurant/photo: the merchant uploads a new cover photo (multipart "photo").
// The old uploaded cover is deleted; the seed photos that ship with the project are left alone.

[$user, $restaurant] = require_merchant();

$files = uploaded_files('photo');
if (count($files) !== 1) {
    json_response(['error' => 'Choose one photo.'], 422);
}
try {
    $name = store_photo($files[0], 'covers', 1600);
} catch (UploadError $e) {
    json_response(['error' => $e->getMessage()], 422);
}

$path = '/api/covers/' . $name;
db()->prepare('UPDATE restaurants SET image_path = ? WHERE id = ?')->execute([$path, $restaurant['id']]);
log_activity($user['id'], 'merchant', 'cover_photo_changed', 'restaurant', $restaurant['id']);

$old = (string) $restaurant['image_path'];
if (str_starts_with($old, '/api/covers/')) {
    delete_photo('covers', substr($old, strlen('/api/covers/')));
}

json_response(['ok' => true, 'image' => $path]);