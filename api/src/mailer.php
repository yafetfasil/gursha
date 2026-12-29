<?php
declare(strict_types=1);

// Plain-text email through an authenticated SMTP relay (Gmail, port 587 with STARTTLS).
// Azure blocks outgoing port 25, so the API never delivers mail itself. The login comes from the
// SMTP_* environment variables (.env on the API server, never in the repository).

// Links in emails always use this address, never the request's Host header, which a client can
// set to any value (password-reset link poisoning).
const APP_URL = 'https://gursha.duckdns.org';
const PASSWORD_RESET_MINUTES = 30;
const MAIL_TIMEOUT_SECONDS = 10;
// Never mailed: domains reserved for testing (RFC 2606), and gursha.com, which the demo accounts
// use but the project does not own.
const RESERVED_MAIL_DOMAINS = ['example.com', 'example.net', 'example.org', 'example', 'test', 'invalid', 'gursha.com'];

final class MailError extends RuntimeException
{
}

function mail_deliverable(string $email): bool
{
    $at = strrchr($email, '@');
    $domain = $at === false ? '' : strtolower(substr($at, 1));
    if ($domain === '') {
        return false;
    }
    foreach (RESERVED_MAIL_DOMAINS as $reserved) {
        if ($domain === $reserved || str_ends_with($domain, '.' . $reserved)) {
            return false;
        }
    }
    return true;
}

// Reads one reply, which may span several "250-" lines; returns [code, text].
function smtp_read($socket): array
{
    $text = '';
    while (true) {
        $line = fgets($socket, 1024);
        if ($line === false) {
            $meta = stream_get_meta_data($socket);
            throw new MailError($meta['timed_out'] ? 'SMTP server timed out' : 'SMTP connection closed');
        }
        $text .= $line;
        if (strlen($line) < 4 || $line[3] !== '-') {
            return [(int) substr($line, 0, 3), trim($text)];
        }
    }
}

// Sends a command and checks the reply code. Errors name the step, never the command itself,
// so the password can't end up in a log.
function smtp_step($socket, string $command, array $expect, string $step): void
{
    if ($command !== '' && fwrite($socket, $command . "\r\n") === false) {
        throw new MailError("SMTP write failed at $step");
    }
    [$code, $text] = smtp_read($socket);
    if (!in_array($code, $expect, true)) {
        throw new MailError("SMTP $step refused: " . mb_substr($text, 0, 200));
    }
}

function mail_message(string $from, string $to, string $subject, string $body): string
{
    $domain = substr((string) strrchr($from, '@'), 1);
    $headers = [
        'Date: ' . date(DATE_RFC2822),
        'From: Gursha <' . $from . '>',
        'To: <' . $to . '>',
        'Subject: ' . mb_encode_mimeheader($subject, 'UTF-8', 'Q'),
        'Message-ID: <' . bin2hex(random_bytes(16)) . '@' . $domain . '>',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: quoted-printable',
        'Auto-Submitted: auto-generated',
    ];
    $body = str_replace(["\r\n", "\r", "\n"], ["\n", "\n", "\r\n"], $body);
    $text = quoted_printable_encode($body);
    // A line starting with a dot is doubled, so it can't end the message early (RFC 5321).
    $text = preg_replace('/^\./m', '..', $text);
    return implode("\r\n", $headers) . "\r\n\r\n" . $text;
}

function send_mail(string $to, string $subject, string $body): void
{
    $host = (string) getenv('SMTP_HOST');
    $port = (int) (getenv('SMTP_PORT') ?: 587);
    $user = (string) getenv('SMTP_USER');
    $pass = (string) getenv('SMTP_PASS');
    if ($host === '' || $user === '' || $pass === '') {
        throw new MailError('SMTP is not configured');
    }
    if (filter_var($to, FILTER_VALIDATE_EMAIL) === false || preg_match('/[\r\n]/', $subject) === 1) {
        throw new MailError('Invalid recipient or subject');
    }

    $context = stream_context_create(['ssl' => [
        'verify_peer'      => true,
        'verify_peer_name' => true,
        'peer_name'        => $host,
    ]]);
    $socket = @stream_socket_client("tcp://$host:$port", $errno, $error, MAIL_TIMEOUT_SECONDS, STREAM_CLIENT_CONNECT, $context);
    if ($socket === false) {
        throw new MailError("SMTP connect failed: $error");
    }
    stream_set_timeout($socket, MAIL_TIMEOUT_SECONDS);
    $helo = 'EHLO ' . parse_url(APP_URL, PHP_URL_HOST);
    try {
        smtp_step($socket, '', [220], 'greeting');
        smtp_step($socket, $helo, [250], 'EHLO');
        smtp_step($socket, 'STARTTLS', [220], 'STARTTLS');
        // From here on, the password and the message are encrypted, and the server's certificate is checked.
        if (@stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT) !== true) {
            throw new MailError('SMTP TLS handshake failed');
        }
        smtp_step($socket, $helo, [250], 'EHLO after TLS');
        smtp_step($socket, 'AUTH PLAIN ' . base64_encode("\0$user\0$pass"), [235], 'login');
        smtp_step($socket, "MAIL FROM:<$user>", [250], 'sender');
        smtp_step($socket, "RCPT TO:<$to>", [250, 251], 'recipient');
        smtp_step($socket, 'DATA', [354], 'DATA');
        smtp_step($socket, mail_message($user, $to, $subject, $body) . "\r\n.", [250], 'message');
        @fwrite($socket, "QUIT\r\n");
    } finally {
        fclose($socket);
    }
}

function send_reset_email(string $to, string $name, string $token): void
{
    $link = APP_URL . '/reset-password.html#token=' . $token;
    send_mail($to, 'Reset your Gursha password',
        "Hi $name,\n\n"
        . "Someone asked to reset the password of your Gursha account. To choose a new password, "
        . "open this link within " . PASSWORD_RESET_MINUTES . " minutes:\n\n$link\n\n"
        . "The link works once. If you didn't ask for this, ignore this email: your password stays the same.\n\n"
        . "Gursha\n");
}

// Creates a one-time reset link and emails it. Only the hash of the 32 random bytes is stored,
// and a new link replaces any older unused one. If the email cannot be sent, the link is cancelled.
function issue_reset_link(int $userId, string $email, string $name): void
{
    $pdo = db();
    $token = bin2hex(random_bytes(32));
    $tokenHash = hash('sha256', $token);
    $pdo->beginTransaction();
    $pdo->prepare('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL')->execute([$userId]);
    $pdo->prepare(
        'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, NOW() + INTERVAL ' . PASSWORD_RESET_MINUTES . ' MINUTE)'
    )->execute([$userId, $tokenHash]);
    $pdo->commit();
    try {
        send_reset_email($email, $name, $token);
    } catch (MailError $e) {
        $pdo->prepare('UPDATE password_resets SET used_at = NOW() WHERE token_hash = ?')->execute([$tokenHash]);
        throw $e;
    }
}

// Tells the owner their password changed, so a change they didn't make doesn't go unnoticed.
// A failure here never undoes the change.
function notify_password_changed(string $to, string $name): void
{
    if (!mail_deliverable($to)) {
        return;
    }
    try {
        send_mail($to, 'Your Gursha password was changed',
            "Hi $name,\n\n"
            . "The password of your Gursha account was just changed, and every other device was logged out.\n\n"
            . "If this was you, there's nothing to do. If it wasn't, reset your password now at "
            . APP_URL . "/forgot-password.html and contact support.\n\n"
            . "Gursha\n");
    } catch (MailError $e) {
        error_log('Password change email failed: ' . $e->getMessage());
    }
}