<?php
declare(strict_types=1);

// GET /api/covers/{name}.jpg: a restaurant cover photo. Covers are public, like the menu.

send_photo('covers', $params[0], true);