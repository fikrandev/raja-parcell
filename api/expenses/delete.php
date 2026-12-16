<?php
/**
 * Expenses - Delete API
 * POST /api/expenses/delete.php
 * Body: { id }
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$input = getInput();
validateRequired($input, ['id']);

$db = getDB();

$stmt = $db->prepare("DELETE FROM operational_expenses WHERE id = ?");
$stmt->execute([intval($input['id'])]);

if ($stmt->rowCount() === 0) {
    jsonResponse(['success' => false, 'message' => 'Data keuangan tidak ditemukan'], 404);
}

jsonResponse(['success' => true, 'message' => 'Data keuangan berhasil dihapus']);
