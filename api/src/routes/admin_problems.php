<?php
declare(strict_types=1);

// GET /api/admin/problems?status=open|resolved|all: problem reports, open ones oldest first.

require_user(['admin']);

$filter = $_GET['status'] ?? 'open';
$where = match ($filter) {
    'resolved' => "WHERE p.status <> 'open'",
    'all'      => '',
    default    => "WHERE p.status = 'open'",
};
$order = $filter === 'open' || !in_array($filter, ['resolved', 'all'], true) ? 'p.created_at ASC' : 'p.created_at DESC';

$rows = db()->query(
    "SELECT o.ref_code, r.name AS restaurant, u.name AS customer, p.kind, p.status, p.refund_cents, p.paid_by,
            DATE_FORMAT(p.created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_iso
     FROM problem_reports p
     JOIN orders o ON o.id = p.order_id
     JOIN restaurants r ON r.id = o.restaurant_id
     JOIN users u ON u.id = p.customer_id
     $where ORDER BY $order LIMIT 100"
)->fetchAll();

json_response(['problems' => array_map(fn(array $row): array => [
    'ref'          => $row['ref_code'],
    'restaurant'   => $row['restaurant'],
    'customer'     => explode(' ', trim($row['customer']))[0],
    'kind_text'    => PROBLEM_KINDS[$row['kind']],
    'status'       => $row['status'],
    'refund_cents' => $row['refund_cents'] === null ? null : (int) $row['refund_cents'],
    'paid_by'      => $row['paid_by'],
    'created_at'   => $row['created_iso'],
], $rows)]);