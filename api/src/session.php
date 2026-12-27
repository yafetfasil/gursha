<?php
declare(strict_types=1);

const SESSION_IDLE_SECONDS = 7200;

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.gc_maxlifetime', (string) SESSION_IDLE_SECONDS);
    session_name('gursha_session');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'secure'   => true,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function csrf_token(): string
{
    start_session();
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function require_csrf(): void
{
    start_session();
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $expected = $_SESSION['csrf'] ?? '';
    if (!is_string($sent) || $expected === '' || !hash_equals($expected, $sent)) {
        json_response(['error' => 'Your session expired. Reload the page and try again.'], 403);
    }
}

function end_session(): void
{
    start_session();
    $_SESSION = [];
    session_destroy();
    setcookie(session_name(), '', [
        'expires'  => time() - 3600,
        'path'     => '/',
        'secure'   => true,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function current_user(): ?array
{
    start_session();
    if (!isset($_SESSION['user_id'])) {
        return null;
    }
    if (time() - ($_SESSION['last_seen'] ?? 0) > SESSION_IDLE_SECONDS) {
        end_session();
        return null;
    }
    $stmt = db()->prepare('SELECT id, name, email, role, status, must_change_password, session_epoch FROM users WHERE id = ?');
    $stmt->execute([$_SESSION['user_id']]);
    $user = $stmt->fetch();
    // Only suspended accounts are thrown out (BR-9). Pending and rejected applicants may stay
    // logged in, but only to read their application status (BR-7). A password reset or change
    // raises session_epoch, which ends every session started before it (BR-93).
    if ($user === false || $user['status'] === 'suspended' || (int) $user['session_epoch'] !== (int) ($_SESSION['epoch'] ?? 0)) {
        end_session();
        return null;
    }
    $_SESSION['last_seen'] = time();
    $user['id'] = (int) $user['id'];
    $user['must_change_password'] = (bool) $user['must_change_password'];
    unset($user['session_epoch']);
    return $user;
}

// Starts the logged-in session for a user (login and password change share this).
function begin_user_session(int $userId, int $epoch): void
{
    start_session();
    session_regenerate_id(true);
    unset($_SESSION['csrf']);
    $_SESSION['user_id'] = $userId;
    $_SESSION['epoch'] = $epoch;
    $_SESSION['last_seen'] = time();
}

// Random password for resets: 18 random bytes, 24 URL-safe characters (about 144 bits).
function random_password(): string
{
    return rtrim(strtr(base64_encode(random_bytes(18)), '+/', '-_'), '=');
}

// Where each account goes after logging in (BR-13). Decided by the server, never by the browser.
function home_page_for(string $role, string $status): string
{
    if (in_array($role, ['merchant', 'rider'], true) && $status !== 'active') {
        return 'application-status.html';
    }
    $pages = [
        'customer' => 'index.html',
        'merchant' => 'merchant.html',
        'rider'    => 'rider.html',
        'admin'    => 'admin.html',
    ];
    return $pages[$role] ?? 'index.html';
}

// Guard for role-only routes: logged in, one of these roles, and active. Otherwise 401 or 403.
// After a reset, nothing works until the temporary password is replaced (BR-94).
function require_user(array $roles): array
{
    $user = current_user();
    if ($user === null) {
        json_response(['error' => 'Please log in first.'], 401);
    }
    if ($user['must_change_password']) {
        json_response(['error' => 'Choose a new password first.', 'must_change_password' => true], 403);
    }
    if (!in_array($user['role'], $roles, true) || $user['status'] !== 'active') {
        json_response(['error' => "You don't have access to this."], 403);
    }
    return $user;
}