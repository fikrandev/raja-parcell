<?php
/**
 * Expenses - Update API
 * POST /api/expenses/update.php
 * Body: { id, description, amount, expense_date }
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$input = getInput();
validateRequired($input, ['id', 'description', 'amount', 'expense_date']);
if (!isset($input['transaction_type']) || !in_array($input['transaction_type'], ['in', 'out'], true)) {
    $input['transaction_type'] = 'out';
}

$db = getDB();
ensureOperationalFinanceSchema($db);

$stmt = $db->prepare("UPDATE operational_expenses SET description = ?, amount = ?, transaction_type = ?, expense_date = ? WHERE id = ?");
$stmt->execute([
    trim($input['description']),
    floatval($input['amount']),
    $input['transaction_type'],
    $input['expense_date'],
    intval($input['id'])
]);

if ($stmt->rowCount() === 0) {
    $stmtCheck = $db->prepare("SELECT id FROM operational_expenses WHERE id = ? LIMIT 1");
    $stmtCheck->execute([intval($input['id'])]);
    if (!$stmtCheck->fetchColumn()) {
        jsonResponse(['success' => false, 'message' => 'Data keuangan tidak ditemukan'], 404);
    }
}

jsonResponse(['success' => true, 'message' => 'Data keuangan berhasil diperbarui']);
