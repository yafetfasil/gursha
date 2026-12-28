<?php
declare(strict_types=1);

// POST /api/merchant/restaurant: the merchant edits their profile (BR-20).
// Changes go live at once.

[$user, $restaurant] = require_merchant();

$changes = save_restaurant_profile($restaurant, restaurant_profile_from_input());

json_response(['ok' => true, 'changed' => array_keys($changes)]);