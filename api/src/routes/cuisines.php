<?php
declare(strict_types=1);

// GET /api/cuisines: the cuisines a restaurant can choose, for the partner application form.

json_response(['cuisines' => CUISINES]);