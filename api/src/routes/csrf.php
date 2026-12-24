<?php
declare(strict_types=1);

json_response(['token' => csrf_token()]);