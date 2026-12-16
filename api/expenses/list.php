<?php
/**
 * Expenses - List API
 * GET /api/expenses/list.php?month=YYYY-MM
 * Auth: Owner only
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}

$user = requireRole('owner');
$db = getDB();
ensureOperationalFinanceSchema($db);
ensureDepositSchema($db);

$month = isset($_GET['month']) ? trim((string) $_GET['month']) : '';
$type = isset($_GET['type']) ? trim((string) $_GET['type']) : '';

$monthStart = null;
$monthEnd = null;
if ($month !== '' && preg_match('/^\d{4}-\d{2}$/', $month)) {
    $dt = DateTime::createFromFormat('Y-m', $month);
    if ($dt && $dt->format('Y-m') === $month) {
        $monthStart = $month . '-01';
        $monthEnd = $dt->format('Y-m-t');
    }
}

$openingBalance = 0.0;
if ($monthStart !== null) {
    $stmt = $db->prepare("
        SELECT COALESCE(SUM(
            CASE WHEN transaction_type = 'in' THEN amount ELSE -amount END
        ), 0) AS opening_balance
        FROM operational_expenses
        WHERE expense_date < ?
    ");
    $stmt->execute([$monthStart]);
    $openingBalance += floatval($stmt->fetchColumn() ?: 0);

    $stmt = $db->prepare("
        SELECT COALESCE(SUM(amount), 0) AS opening_balance
        FROM deposits
        WHERE status = 'verified'
          AND DATE(updated_at) < ?
    ");
    $stmt->execute([$monthStart]);
    $openingBalance += floatval($stmt->fetchColumn() ?: 0);
}

$manualConditions = [];
$manualParams = [];
$depositConditions = ["d.status = 'verified'"];
$depositParams = [];

if ($monthStart !== null && $monthEnd !== null) {
    $manualConditions[] = "oe.expense_date BETWEEN ? AND ?";
    $manualParams[] = $monthStart;
    $manualParams[] = $monthEnd;

    $depositConditions[] = "DATE(d.updated_at) BETWEEN ? AND ?";
    $depositParams[] = $monthStart;
    $depositParams[] = $monthEnd;
}

if (in_array($type, ['in', 'out'], true)) {
    $manualConditions[] = "oe.transaction_type = ?";
    $manualParams[] = $type;
    if ($type === 'out') {
        $depositConditions[] = "1 = 0";
    }
}

$manualWhere = !empty($manualConditions) ? ('WHERE ' . implode(' AND ', $manualConditions)) : '';
$depositWhere = 'WHERE ' . implode(' AND ', $depositConditions);

$query = "
    SELECT *
    FROM (
        SELECT
            oe.id AS id,
            'manual' AS source_type,
            oe.expense_date AS transaction_date,
            oe.description AS description,
            oe.transaction_type AS transaction_type,
            oe.amount AS amount,
            oe.created_at AS source_time
        FROM operational_expenses oe
        $manualWhere

        UNION ALL

        SELECT
            d.id AS id,
            'verified_deposit' AS source_type,
            DATE(d.updated_at) AS transaction_date,
            CONCAT('Setoran agen terverifikasi - ', u.name, ' (', COALESCE(pp.name, 'Tanpa Paket'), ')') AS description,
            'in' AS transaction_type,
            d.amount AS amount,
            d.updated_at AS source_time
        FROM deposits d
        JOIN users u ON u.id = d.agent_id
        LEFT JOIN parcel_packages pp ON pp.id = d.package_id
        $depositWhere
    ) ledger
    ORDER BY ledger.transaction_date ASC, ledger.source_time ASC, ledger.id ASC
";

$stmt = $db->prepare($query);
$stmt->execute(array_merge($manualParams, $depositParams));
$rows = $stmt->fetchAll();

$totalIn = 0.0;
$totalOut = 0.0;
$runningBalance = $openingBalance;
$ledger = [];

foreach ($rows as $row) {
    $amount = floatval($row['amount']);
    $isIn = ($row['transaction_type'] ?? 'out') === 'in';

    if ($isIn) {
        $totalIn += $amount;
        $runningBalance += $amount;
    } else {
        $totalOut += $amount;
        $runningBalance -= $amount;
    }

    $ledger[] = [
        'id' => intval($row['id']),
        'source_type' => $row['source_type'],
        'is_auto' => $row['source_type'] === 'verified_deposit',
        'transaction_date' => $row['transaction_date'],
        'expense_date' => $row['transaction_date'],
        'description' => $row['description'],
        'transaction_type' => $isIn ? 'in' : 'out',
        'amount' => $amount,
        'money_in' => $isIn ? $amount : 0.0,
        'money_out' => $isIn ? 0.0 : $amount,
        'running_balance' => round($runningBalance, 2)
    ];
}

jsonResponse([
    'success' => true,
    'data' => $ledger,
    'summary' => [
        'opening_balance' => round($openingBalance, 2),
        'total_in' => round($totalIn, 2),
        'total_out' => round($totalOut, 2),
        'balance' => round($openingBalance + $totalIn - $totalOut, 2),
        // Backward compatibility (sebelumnya total pengeluaran)
        'total' => round($totalOut, 2)
    ]
]);
