<?php
declare(strict_types=1);

// POST /api/cart/clear

cart_put(null);
json_response(cart_view());