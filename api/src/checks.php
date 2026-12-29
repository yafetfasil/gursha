<?php
declare(strict_types=1);

// Password and phone rules shared by every form that sets them. frontend/js/api.js applies the
// same rules while the user types; these are the ones that count.

const PASSWORD_MIN = 10;
const PASSWORD_MAX = 256;

// Words that top leaked-password lists, alone or with numbers and symbols around them (NIST SP 800-63B).
const COMMON_PASSWORD_WORDS = [
    'password', 'passwort', 'passe', 'qwerty', 'azerty', 'qwertz', 'iloveyou', 'welcome', 'admin',
    'administrator', 'letmein', 'login', 'monkey', 'dragon', 'football', 'baseball', 'soccer', 'princess',
    'sunshine', 'shadow', 'master', 'superman', 'batman', 'trustno', 'starwars', 'pokemon', 'whatever',
    'freedom', 'secret', 'changeme', 'default', 'abc', 'abcd', 'test', 'tester', 'guest', 'user', 'hello',
    'charlie', 'michael', 'jordan', 'jennifer', 'hunter', 'killer', 'computer', 'internet', 'samsung',
    'iphone', 'google', 'facebook', 'instagram', 'ciao', 'amore', 'tiamo', 'juventus', 'forzajuve',
    'napoli', 'forzanapoli', 'milan', 'forzamilan', 'inter', 'forzainter', 'roma', 'forzaroma', 'lazio',
    'italia', 'messina', 'sicilia', 'palermo', 'catania', 'gursha', 'food', 'pizza', 'delivery',
];

const PASSWORD_SEQUENCES = [
    'abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiopasdfghjklzxcvbnm', 'qazwsxedcrfvtgbyhnujmikolp',
    '1qaz2wsx3edc4rfv5tgb6yhn7ujm8ik9ol0p', '1q2w3e4r5t6y7u8i9o0p', 'azertyuiopqsdfghjklmwxcvbn',
];

// Returns why a new password would be easy to guess, or null when it is fine.
// $personal: the user's own name and email, which must not be part of the password.
function password_problem(string $password, array $personal = []): ?string
{
    $length = mb_strlen($password);
    if ($length < PASSWORD_MIN) {
        return 'Your password needs at least ' . PASSWORD_MIN . ' characters.';
    }
    if ($length > PASSWORD_MAX) {
        return 'Your password can be up to ' . PASSWORD_MAX . ' characters.';
    }
    $lower = mb_strtolower($password);
    $guessable = 'This password is easy to guess. Try three or four unrelated words.';

    if (count(array_unique(mb_str_split($lower))) < 5 || is_password_sequence($lower)) {
        return $guessable;
    }
    // The word in the middle once digits, symbols and number-for-letter swaps are taken off.
    $core = strtr(trim($lower, "0123456789 !?.,;:-_*#@$%&+=~'\"()[]{}/\\|<>^"), '013457@$', 'oieastas');
    if ($core === '' || in_array($core, COMMON_PASSWORD_WORDS, true) || is_password_sequence($core)) {
        return $guessable;
    }
    $digits = preg_replace('/[^0-9]/', '', $lower);
    if ($digits !== '' && strlen($digits) >= 8 && strlen($digits) >= $length - 2 && is_password_sequence($digits)) {
        return $guessable;
    }
    foreach (personal_words($personal) as $word) {
        if (str_contains($lower, $word)) {
            return "Don't use your name or email in your password.";
        }
    }
    return null;
}

function is_password_sequence(string $text): bool
{
    if (strlen($text) < 4) {
        return false;
    }
    foreach (PASSWORD_SEQUENCES as $row) {
        if (str_contains($row, $text) || str_contains(strrev($row), $text)) {
            return true;
        }
    }
    return false;
}

// Name parts and the part of the email before the @, at least 3 letters long.
function personal_words(array $personal): array
{
    $words = [];
    foreach ($personal as $value) {
        $value = mb_strtolower((string) $value);
        $at = mb_strpos($value, '@');
        if ($at !== false) {
            $value = mb_substr($value, 0, $at);
        }
        foreach (preg_split('/[^\p{L}\p{N}]+/u', $value) as $part) {
            if (mb_strlen($part) >= 3) {
                $words[] = $part;
            }
        }
    }
    return array_values(array_unique($words));
}

// Italian numbers only: mobiles are 3 plus 8 or 9 digits, landlines 0 plus 5 to 10 digits.
// +39, 0039 or 39 in front is optional (39 only on numbers longer than 10 digits, since a mobile
// can itself start with 39). Returns the number as "+39 347 123 4567", or null.
function italian_phone(string $input): ?string
{
    $digits = preg_replace('/[\s.\-\/()]/', '', $input);
    if (str_starts_with($digits, '+39')) {
        $digits = substr($digits, 3);
    } elseif (str_starts_with($digits, '0039')) {
        $digits = substr($digits, 4);
    } elseif (str_starts_with($digits, '39') && strlen($digits) > 10) {
        $digits = substr($digits, 2);
    }
    if (preg_match('/^(3[0-9]{8,9}|0[0-9]{5,10})$/', $digits) !== 1) {
        return null;
    }
    $groups = strlen($digits) === 10 || strlen($digits) === 9
        ? [substr($digits, 0, 3), substr($digits, 3, 3), substr($digits, 6)]
        : [substr($digits, 0, 3), substr($digits, 3)];
    return '+39 ' . implode(' ', $groups);
}

const PHONE_HELP = 'Enter a valid phone number, like +39 000 000 0000.';