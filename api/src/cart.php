<?php
declare(strict_types=1);

// Session cart: ['restaurant_id' => int, 'items' => [itemId => quantity]].
// Prices, availability and totals are always recalculated from the database.

const CART_MAX_QUANTITY = 20;
const CART_MAX_LINES = 30;

function cart_get(): ?array
{
    start_session();
    return $_SESSION['cart'] ?? null;
}

function cart_put(?array $cart): void
{
    start_session();
    if ($cart === null || $cart['items'] === []) {
        unset($_SESSION['cart']);
    } else {
        $_SESSION['cart'] = $cart;
    }
}

function format_euros(int $cents): string
{
    return '€' . number_format($cents / 100, 2);
}

// Full cart for display and checkout: lines, totals, and the problems that block checkout.
function cart_view(): array
{
    $empty = [
        'restaurant'     => null,
        'lines'          => [],
        'subtotal_cents' => 0,
        'fee_cents'      => null,
        'total_cents'    => 0,
        'problems'       => [],
        'can_checkout'   => false,
    ];

    $cart = cart_get();
    if ($cart === null) {
        return $empty;
    }

    $ids = array_keys($cart['items']);
    $placeholders = implode(',', array_fill(0, count($ids), '?'));
    $stmt = db()->prepare(
        "SELECT id, name, price_cents, is_available, is_archived
         FROM menu_items WHERE restaurant_id = ? AND id IN ($placeholders)"
    );
    $stmt->execute(array_merge([$cart['restaurant_id']], $ids));
    $rows = [];
    foreach ($stmt as $row) {
        $rows[(int) $row['id']] = $row;
    }

    // Drop dishes that were archived or no longer exist.
    $lines = [];
    $subtotal = 0;
    $soldOut = false;
    foreach ($cart['items'] as $id => $quantity) {
        $row = $rows[$id] ?? null;
        if ($row === null || (int) $row['is_archived'] === 1) {
            unset($cart['items'][$id]);
            continue;
        }
        $available = (bool) $row['is_available'];
        $lineCents = (int) $row['price_cents'] * $quantity;
        $lines[] = [
            'item_id'     => $id,
            'name'        => $row['name'],
            'price_cents' => (int) $row['price_cents'],
            'quantity'    => $quantity,
            'line_cents'  => $lineCents,
            'available'   => $available,
        ];
        if ($available) {
            $subtotal += $lineCents;
        } else {
            $soldOut = true;
        }
    }
    cart_put($cart);
    if ($lines === []) {
        return $empty;
    }

    $found = fetch_restaurants((int) $cart['restaurant_id']);
    $restaurant = $found[0] ?? null;
    $problems = [];

    if ($restaurant === null) {
        $problems[] = ['code' => 'restaurant_unavailable', 'message' => 'This restaurant is not available on Gursha right now.', 'action' => 'Restaurant unavailable'];
    } else {
        if (!isset($restaurant['in_range'])) {
            $problems[] = ['code' => 'no_address', 'message' => 'Set your delivery address to see the delivery fee.', 'action' => 'Set your delivery address'];
        } elseif (!$restaurant['in_range']) {
            $problems[] = ['code' => 'too_far', 'message' => "This restaurant doesn't deliver to your address.", 'action' => 'Too far to deliver'];
        }
        if ($restaurant['is_paused'] || !$restaurant['is_open']) {
            $problems[] = ['code' => 'closed', 'message' => 'The restaurant is not taking orders right now.', 'action' => 'Not taking orders now'];
        }
        if ($subtotal < $restaurant['min_order_cents']) {
            $problems[] = [
                'code'    => 'min_order',
                'message' => 'Add ' . format_euros($restaurant['min_order_cents'] - $subtotal)
                           . ' more to reach the ' . format_euros($restaurant['min_order_cents']) . ' minimum.',
                'action'  => 'Add ' . format_euros($restaurant['min_order_cents'] - $subtotal) . ' more',
            ];
        }
    }
    if ($soldOut) {
        $problems[] = ['code' => 'sold_out', 'message' => 'Remove the sold-out dishes to continue.', 'action' => 'Remove sold-out dishes'];
    }

    $fee = isset($restaurant['fee_cents']) && $restaurant['in_range'] ? $restaurant['fee_cents'] : null;

    return [
        'restaurant'     => $restaurant === null ? null : [
            'id'              => $restaurant['id'],
            'name'            => $restaurant['name'],
            'min_order_cents' => $restaurant['min_order_cents'],
            'eta_minutes'     => $restaurant['eta_minutes'] ?? null,
            'distance_m'      => $restaurant['distance_m'] ?? null,
        ],
        'lines'          => $lines,
        'subtotal_cents' => $subtotal,
        'fee_cents'      => $fee,
        'total_cents'    => $subtotal + ($fee ?? 0),
        'problems'       => $problems,
        'can_checkout'   => $problems === [],
    ];
}