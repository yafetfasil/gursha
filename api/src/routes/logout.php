<?php
declare(strict_types=1);

$user = current_user();
if ($user !== null) {
    log_activity($user['id'], $user['role'], 'logout', 'user', $user['id']);
}
end_session();
json_response(['ok' => true]);