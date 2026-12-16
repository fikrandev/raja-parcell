<?php
/**
 * Reset Data Aplikasi (Owner Utility)
 * Jalankan via browser: /reset.php
 *
 * Pilih data yang ingin direset menggunakan checkbox.
 * Hanya data yang dicentang yang akan dihapus.
 */

require_once __DIR__ . '/config/database.php';

function countRows(PDO $db, string $table): int
{
    $stmt = $db->query("SELECT COUNT(*) AS total FROM `{$table}`");
    return (int) ($stmt->fetch()['total'] ?? 0);
}

function wipeTable(PDO $db, string $table): int
{
    $total = countRows($db, $table);
    $db->exec("DELETE FROM `{$table}`");
    $db->exec("ALTER TABLE `{$table}` AUTO_INCREMENT = 1");
    return $total;
}

function wipeAgenUsers(PDO $db): int
{
    $stmtCount = $db->query("SELECT COUNT(*) AS total FROM users WHERE role = 'agen'");
    $total = (int) ($stmtCount->fetch()['total'] ?? 0);
    $stmtDelete = $db->prepare("DELETE FROM users WHERE role = 'agen'");
    $stmtDelete->execute();
    return $total;
}

$resetOptions = [
    'member_payments' => 'Pembayaran anggota (`member_payments`)',
    'deposits' => 'Setoran agen (`deposits`)',
    'operational_expenses' => 'Keuangan masuk/keluar (`operational_expenses`)',
    'agent_members' => 'Data anggota agen (`agent_members`)',
    'agent_packages' => 'Relasi paket agen (`agent_packages`)',
    'users_agen' => 'Akun agen (`users` role = agen)',
    'package_products' => 'Relasi paket-produk (`package_products`)',
    'reference_products' => 'Referensi produk (`reference_products`)',
    'parcel_packages' => 'Paket parsel (`parcel_packages`)',
];

$message = '';
$isSuccess = false;
$executed = [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $selected = isset($_POST['reset_items']) && is_array($_POST['reset_items'])
        ? array_values(array_intersect(array_keys($resetOptions), $_POST['reset_items']))
        : [];
    $confirmed = isset($_POST['confirm_reset']) && $_POST['confirm_reset'] === 'yes';

    if (empty($selected)) {
        $message = 'Pilih minimal 1 data yang ingin direset.';
    } elseif (!$confirmed) {
        $message = 'Centang konfirmasi reset terlebih dahulu.';
    } else {
        $db = null;
        $fkDisabled = false;
        try {
            $db = getDB();
            $db->beginTransaction();
            $db->exec('SET FOREIGN_KEY_CHECKS = 0');
            $fkDisabled = true;

            foreach ($selected as $key) {
                switch ($key) {
                    case 'member_payments':
                        $deleted = wipeTable($db, 'member_payments');
                        break;
                    case 'deposits':
                        $deleted = wipeTable($db, 'deposits');
                        break;
                    case 'operational_expenses':
                        $deleted = wipeTable($db, 'operational_expenses');
                        break;
                    case 'agent_members':
                        $deleted = wipeTable($db, 'agent_members');
                        break;
                    case 'agent_packages':
                        $deleted = wipeTable($db, 'agent_packages');
                        break;
                    case 'users_agen':
                        $deleted = wipeAgenUsers($db);
                        break;
                    case 'package_products':
                        $deleted = wipeTable($db, 'package_products');
                        break;
                    case 'reference_products':
                        $deleted = wipeTable($db, 'reference_products');
                        break;
                    case 'parcel_packages':
                        $deleted = wipeTable($db, 'parcel_packages');
                        break;
                    default:
                        $deleted = 0;
                        break;
                }

                $executed[] = $resetOptions[$key] . ' : ' . $deleted . ' data dihapus';
            }

            $db->exec('SET FOREIGN_KEY_CHECKS = 1');
            $fkDisabled = false;
            $db->commit();

            $isSuccess = true;
            $message = 'Reset selesai. Hanya data yang dicentang yang dihapus.';
        } catch (Throwable $e) {
            try {
                if ($db instanceof PDO && $db->inTransaction()) {
                    $db->rollBack();
                }
            } catch (Throwable $ignored) {
            }

            try {
                if ($db instanceof PDO && $fkDisabled) {
                    $db->exec('SET FOREIGN_KEY_CHECKS = 1');
                }
            } catch (Throwable $ignored) {
            }

            $message = 'Gagal reset data: ' . $e->getMessage();
        }
    }
}
?>
<!doctype html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Reset Data Aplikasi</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            background: #f8fafc;
            margin: 0;
            padding: 24px;
            color: #0f172a;
        }
        .card {
            max-width: 760px;
            margin: 0 auto;
            background: #fff;
            border: 1px solid #e2e8f0;
            border-radius: 14px;
            padding: 20px;
        }
        h1 {
            margin: 0 0 8px;
            font-size: 24px;
        }
        p {
            margin: 8px 0;
            line-height: 1.5;
        }
        .warn {
            margin: 14px 0;
            padding: 10px 12px;
            border: 1px solid #fed7aa;
            background: #fff7ed;
            color: #9a3412;
            border-radius: 10px;
            font-size: 14px;
        }
        .ok, .err {
            margin: 14px 0;
            padding: 10px 12px;
            border-radius: 10px;
            font-size: 14px;
            word-break: break-word;
        }
        .ok {
            border: 1px solid #bbf7d0;
            background: #ecfdf5;
            color: #166534;
        }
        .err {
            border: 1px solid #fecaca;
            background: #fef2f2;
            color: #991b1b;
        }
        .group {
            margin: 14px 0;
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            overflow: hidden;
        }
        .group-title {
            margin: 0;
            padding: 10px 12px;
            background: #f8fafc;
            border-bottom: 1px solid #e2e8f0;
            font-size: 14px;
            font-weight: 700;
            color: #334155;
        }
        .option {
            display: block;
            padding: 10px 12px;
            border-bottom: 1px solid #f1f5f9;
            font-size: 14px;
            color: #334155;
        }
        .option:last-child {
            border-bottom: none;
        }
        .option input {
            margin-right: 8px;
            transform: translateY(1px);
        }
        .confirm {
            margin: 14px 0;
            padding: 10px 12px;
            border: 1px solid #fecaca;
            background: #fef2f2;
            border-radius: 10px;
            color: #7f1d1d;
            font-size: 14px;
        }
        .confirm input {
            margin-right: 8px;
            transform: translateY(1px);
        }
        button {
            border: none;
            background: #dc2626;
            color: #fff;
            font-weight: 700;
            border-radius: 10px;
            padding: 10px 16px;
            cursor: pointer;
        }
        button:hover {
            background: #b91c1c;
        }
        ul {
            margin: 8px 0 0 16px;
            padding: 0;
        }
        li {
            margin: 4px 0;
        }
    </style>
</head>
<body>
    <div class="card">
        <h1>Reset Data Aplikasi</h1>
        <p>Pilih data yang ingin dihapus/reset. Sistem hanya menghapus data yang Anda centang.</p>
        <div class="warn">
            Aman untuk akun owner dan pengaturan aplikasi: data owner, `settings`, dan file aplikasi tidak disentuh.
        </div>

        <?php if ($message !== ''): ?>
            <div class="<?php echo $isSuccess ? 'ok' : 'err'; ?>">
                <?php echo htmlspecialchars($message, ENT_QUOTES, 'UTF-8'); ?>
                <?php if ($isSuccess && !empty($executed)): ?>
                    <ul>
                        <?php foreach ($executed as $row): ?>
                            <li><?php echo htmlspecialchars($row, ENT_QUOTES, 'UTF-8'); ?></li>
                        <?php endforeach; ?>
                    </ul>
                <?php endif; ?>
            </div>
        <?php endif; ?>

        <form method="post">
            <div class="group">
                <div class="group-title">Data Transaksi</div>
                <label class="option"><input type="checkbox" name="reset_items[]" value="member_payments"> <?php echo htmlspecialchars($resetOptions['member_payments'], ENT_QUOTES, 'UTF-8'); ?></label>
                <label class="option"><input type="checkbox" name="reset_items[]" value="deposits"> <?php echo htmlspecialchars($resetOptions['deposits'], ENT_QUOTES, 'UTF-8'); ?></label>
                <label class="option"><input type="checkbox" name="reset_items[]" value="operational_expenses"> <?php echo htmlspecialchars($resetOptions['operational_expenses'], ENT_QUOTES, 'UTF-8'); ?></label>
            </div>

            <div class="group">
                <div class="group-title">Data Agen & Anggota</div>
                <label class="option"><input type="checkbox" name="reset_items[]" value="agent_members"> <?php echo htmlspecialchars($resetOptions['agent_members'], ENT_QUOTES, 'UTF-8'); ?></label>
                <label class="option"><input type="checkbox" name="reset_items[]" value="agent_packages"> <?php echo htmlspecialchars($resetOptions['agent_packages'], ENT_QUOTES, 'UTF-8'); ?></label>
                <label class="option"><input type="checkbox" name="reset_items[]" value="users_agen"> <?php echo htmlspecialchars($resetOptions['users_agen'], ENT_QUOTES, 'UTF-8'); ?></label>
            </div>

            <div class="group">
                <div class="group-title">Data Master Paket & Produk</div>
                <label class="option"><input type="checkbox" name="reset_items[]" value="package_products"> <?php echo htmlspecialchars($resetOptions['package_products'], ENT_QUOTES, 'UTF-8'); ?></label>
                <label class="option"><input type="checkbox" name="reset_items[]" value="reference_products"> <?php echo htmlspecialchars($resetOptions['reference_products'], ENT_QUOTES, 'UTF-8'); ?></label>
                <label class="option"><input type="checkbox" name="reset_items[]" value="parcel_packages"> <?php echo htmlspecialchars($resetOptions['parcel_packages'], ENT_QUOTES, 'UTF-8'); ?></label>
            </div>

            <label class="confirm">
                <input type="checkbox" name="confirm_reset" value="yes">
                Saya paham, data yang dicentang akan dihapus permanen.
            </label>

            <button type="submit">Reset Data Terpilih</button>
        </form>
    </div>
</body>
</html>

