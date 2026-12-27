<?php
declare(strict_types=1);

// POST /api/applications/merchant: a restaurant applies to join Gursha (BR-5, BR-61).
// Creates the owner's account and the restaurant together, both Pending, in one transaction,
// with an optional cover photo (multipart "photo", checked and re-encoded like every upload).
// Pending restaurants are invisible to customers: the catalog only shows status 'live'.

const MAX_APPLICATIONS_PER_IP_PER_HOUR = 5;
const MAX_PIN_FROM_ADDRESS_M = 300;

// 1. Spam guard: at most 5 applications per IP address per hour, counted from the activity log.
$stmt = db()->prepare(
    "SELECT COUNT(*) FROM activity_log
     WHERE action = 'application_submitted' AND ip = ? AND created_at > NOW() - INTERVAL 1 HOUR"
);
$stmt->execute([client_ip()]);
if ((int) $stmt->fetchColumn() >= MAX_APPLICATIONS_PER_IP_PER_HOUR) {
    json_response(['error' => 'Too many applications from this network. Please try again later.'], 429);
}

// 2. Validate every field (cheap checks first, before any network lookup).
$name           = input('name');
$email          = mb_strtolower(input('email'));
$phone          = input('phone');
$password       = input('password', false);
$restaurantName = input('restaurant_name');
$cuisine        = input('cuisine');
$description    = input('description');
$address        = input('address');
$lat            = filter_var(input('lat'), FILTER_VALIDATE_FLOAT);
$lng            = filter_var(input('lng'), FILTER_VALIDATE_FLOAT);

if ($name === '' || mb_strlen($name) > 100) {
    json_response(['error' => 'Please enter your name (up to 100 characters).'], 422);
}
if (mb_strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
    json_response(['error' => 'Please enter a valid email address.'], 422);
}
if (preg_match('/^\+?[0-9 ]{6,20}$/', $phone) !== 1) {
    json_response(['error' => 'Please enter a phone number we can reach you on.'], 422);
}
if (mb_strlen($password) < 10 || mb_strlen($password) > 256) {
    json_response(['error' => 'Your password needs at least 10 characters.'], 422);
}
if ($restaurantName === '' || mb_strlen($restaurantName) > 100) {
    json_response(['error' => "Please enter the restaurant's name (up to 100 characters)."], 422);
}
if (!in_array($cuisine, CUISINES, true)) {
    json_response(['error' => 'Please choose a cuisine from the list.'], 422);
}
if (mb_strlen($description) < 10 || mb_strlen($description) > 500) {
    json_response(['error' => 'Please describe the restaurant in 10 to 500 characters.'], 422);
}
if (mb_strlen($address) < 5 || mb_strlen($address) > 200) {
    json_response(['error' => "Please enter the restaurant's full street address."], 422);
}
if ($lat === false || $lng === false || $lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) {
    json_response(['error' => "Look up the address and place the pin on your entrance."], 422);
}

// 3. The address must exist, and the pin must sit near it (BR-61). Uses the shared cache.
try {
    $place = geocode_address($address);
} catch (RuntimeException $e) {
    error_log('Geocoding failed: ' . $e->getMessage());
    json_response(['error' => "We can't check addresses right now. Please try again in a minute."], 503);
}
if ($place === null) {
    json_response(['error' => "We couldn't find that address. Try adding the street number and city."], 422);
}
if (haversine_m($place['lat'], $place['lng'], $lat, $lng) > MAX_PIN_FROM_ADDRESS_M) {
    json_response(['error' => 'The pin is more than 300 m from the address. Move it onto your entrance, or fix the address.'], 422);
}

// 4. The cover photo, last of the checks: only an otherwise valid application stores a file.
$photos = uploaded_files('photo');
if (count($photos) > 1) {
    json_response(['error' => 'Choose one cover photo.'], 422);
}
$cover = null;
if ($photos !== []) {
    try {
        $cover = store_photo($photos[0], 'covers', 1600);
    } catch (UploadError $e) {
        json_response(['error' => $e->getMessage()], 422);
    }
}

// 5. Account + restaurant + log entry: all or nothing.
$hash = password_hash($password, PASSWORD_ARGON2ID);

$pdo = db();
$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare(
        "INSERT INTO users (name, email, phone, password_hash, role, status)
         VALUES (?, ?, ?, ?, 'merchant', 'pending')"
    );
    $stmt->execute([$name, $email, $phone, $hash]);
    $userId = (int) $pdo->lastInsertId();

    $stmt = $pdo->prepare(
        "INSERT INTO restaurants (owner_id, name, description, cuisine, image_path, address, lat, lng, phone, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')"
    );
    $stmt->execute([
        $userId, $restaurantName, $description, $cuisine, $cover === null ? null : '/api/covers/' . $cover,
        $address, round($lat, 6), round($lng, 6), $phone,
    ]);
    $restaurantId = (int) $pdo->lastInsertId();

    log_activity($userId, 'merchant', 'application_submitted', 'restaurant', $restaurantId, ['restaurant' => $restaurantName]);
    $pdo->commit();
} catch (PDOException $e) {
    $pdo->rollBack();
    if ($cover !== null) {
        delete_photo('covers', $cover);
    }
    if ((int) $e->errorInfo[1] === 1062) {
        json_response(['error' => "This email can't be used. Try another, or log in."], 409);
    }
    throw $e;
}

json_response(['ok' => true], 201);