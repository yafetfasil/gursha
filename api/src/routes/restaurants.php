<?php
declare(strict_types=1);

json_response(['restaurants' => fetch_restaurants()]);