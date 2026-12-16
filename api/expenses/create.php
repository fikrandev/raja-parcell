<?php
/**
 * Expenses - Create API
 * POST /api/expenses/create.php
 * Body: { description, amount, expense_date }
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$input = getInput();
validateRequired($input, ['description', 'amount', 'expense_date']);
if (!isset($input['transaction_type']) || !in_array($input['transaction_type'], ['in', 'out'], true)) {
    $input['transaction_type'] = 'out';
}

if (floatval($input['amount']) <= 0) {
    jsonResponse(['success' => false, 'message' => 'Jumlah harus lebih dari 0'], 400);
}

$db = getDB();
ensureOperationalFinanceSchema($db);

$stmt = $db->prepare("INSERT INTO operational_expenses (description, amount, transaction_type, expense_date) VALUES (?, ?, ?, ?)");
$stmt->execute([
    trim($input['description']),
    floatval($input['amount']),
    $input['transaction_type'],
    $input['expense_date']
]);

jsonResponse([
    'success' => true,
    'message' => $input['transaction_type'] === 'in' ? 'Uang masuk berhasil ditambahkan' : 'Uang keluar berhasil ditambahkan',
    'data' => ['id' => $db->lastInsertId()]
], 201);
