<?php
require_once __DIR__ . '/config/app.php';

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');

$baseUrl = BASE_URL === '' ? '' : BASE_URL;
$opcacheAvailable = function_exists('opcache_reset');
$opcacheCleared = $opcacheAvailable ? @opcache_reset() : false;
clearstatcache(true);
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Clear Cache - Raja Parcel</title>
    <meta http-equiv="Cache-Control" content="no-store, no-cache, must-revalidate, max-age=0">
    <meta http-equiv="Pragma" content="no-cache">
    <meta http-equiv="Expires" content="0">
    <style>
        * { box-sizing: border-box; }
        body {
            margin: 0;
            font-family: Arial, sans-serif;
            background: #f3f4f6;
            color: #111827;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 1.25rem;
        }
        .wrap {
            width: 100%;
            max-width: 640px;
            background: #ffffff;
            border-radius: 16px;
            box-shadow: 0 16px 40px rgba(15, 23, 42, 0.12);
            padding: 1.5rem;
        }
        .title {
            margin: 0 0 0.4rem;
            font-size: 1.6rem;
            font-weight: 800;
            color: #b91c1c;
        }
        .desc {
            margin: 0 0 1rem;
            color: #4b5563;
            line-height: 1.6;
        }
        .status-box {
            display: grid;
            gap: 0.75rem;
            margin-bottom: 1rem;
        }
        .status-item {
            border: 1px solid #e5e7eb;
            border-radius: 12px;
            padding: 0.85rem 1rem;
            background: #f9fafb;
        }
        .status-item strong {
            display: block;
            margin-bottom: 0.3rem;
        }
        .ok { color: #166534; }
        .warn { color: #92400e; }
        .muted { color: #6b7280; }
        .actions {
            display: grid;
            gap: 0.75rem;
        }
        .quick-links {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 0.65rem;
            margin-top: 0.9rem;
        }
        .btn {
            width: 100%;
            border: none;
            border-radius: 12px;
            padding: 0.95rem 1rem;
            font-size: 1rem;
            font-weight: 700;
            cursor: pointer;
            text-decoration: none;
            text-align: center;
        }
        .btn-primary {
            background: linear-gradient(135deg, #dc2626, #b91c1c);
            color: #fff;
        }
        .btn-secondary {
            background: #eef2ff;
            color: #1d4ed8;
        }
        .links {
            display: grid;
            gap: 0.55rem;
            margin-top: 1rem;
        }
        .links a {
            color: #1d4ed8;
            text-decoration: none;
            font-weight: 700;
        }
        .steps {
            margin: 1rem 0 0;
            padding: 0.9rem 1rem;
            background: #fff7ed;
            border: 1px solid #fdba74;
            border-radius: 12px;
            color: #9a3412;
            line-height: 1.6;
            font-size: 0.92rem;
        }
        #client-log {
            margin-top: 1rem;
            border: 1px solid #e5e7eb;
            background: #0f172a;
            color: #e5e7eb;
            border-radius: 12px;
            padding: 0.9rem;
            min-height: 110px;
            font-family: Consolas, monospace;
            font-size: 0.84rem;
            white-space: pre-line;
        }
        @media (max-width: 640px) {
            .quick-links {
                grid-template-columns: 1fr;
            }
        }
    </style>
</head>
<body>
    <div class="wrap">
        <h1 class="title">Clear Cache Raja Parcel</h1>
        <p class="desc">
            Halaman ini membantu menyamakan versi aplikasi di browser dengan versi terbaru yang sudah kamu upload ke VPS.
        </p>

        <div class="status-box">
            <div class="status-item">
                <strong>Cache Server</strong>
                <?php if ($opcacheAvailable): ?>
                    <span class="<?php echo $opcacheCleared ? 'ok' : 'warn'; ?>">
                        <?php echo $opcacheCleared ? 'OPcache berhasil di-reset.' : 'OPcache tersedia, tapi tidak berhasil di-reset.'; ?>
                    </span>
                <?php else: ?>
                    <span class="muted">OPcache tidak aktif atau tidak tersedia di server ini.</span>
                <?php endif; ?>
            </div>

            <div class="status-item">
                <strong>Cache Browser</strong>
                <span class="muted">Gunakan tombol di bawah untuk hapus service worker dan Cache Storage untuk origin ini.</span>
            </div>
        </div>

        <div class="actions">
            <button class="btn btn-primary" id="btnClearCache" type="button">Hapus Cache Browser Aplikasi</button>
            <button class="btn btn-secondary" id="btnReloadApp" type="button">Reload Aplikasi</button>
        </div>

        <div id="client-log">Siap membersihkan cache aplikasi.</div>

        <div class="steps">
            Pakai file ini setelah upload ke VPS. Urutannya paling aman:
            1. Buka halaman ini di domain VPS.
            2. Klik <strong>Hapus Cache Browser Aplikasi</strong>.
            3. Setelah selesai, buka ulang dashboard dari tombol cepat di bawah.
        </div>

        <div class="quick-links">
            <a class="btn btn-secondary" href="<?php echo $baseUrl; ?>/?v=<?php echo time(); ?>">Landing Baru</a>
            <a class="btn btn-secondary" href="<?php echo $baseUrl; ?>/agen/?v=<?php echo time(); ?>">Agen Baru</a>
            <a class="btn btn-secondary" href="<?php echo $baseUrl; ?>/owner/?v=<?php echo time(); ?>">Owner Baru</a>
        </div>

        <div class="links">
            <a href="<?php echo $baseUrl; ?>/">Buka Landing Page</a>
            <a href="<?php echo $baseUrl; ?>/agen/">Buka Dashboard Agen</a>
            <a href="<?php echo $baseUrl; ?>/owner/">Buka Dashboard Owner</a>
        </div>
    </div>

    <script>
        const logEl = document.getElementById('client-log');

        function appendLog(message) {
            logEl.textContent += "\n" + message;
        }

        async function clearBrowserCache() {
            logEl.textContent = 'Memulai pembersihan cache browser...';

            try {
                const swUrl = '<?php echo $baseUrl; ?>/sw.js?flush=' + Date.now();
                await fetch(swUrl, { cache: 'reload' });
                appendLog('Service worker terbaru berhasil dipanggil ulang.');
            } catch (error) {
                appendLog('Pemanggilan ulang service worker gagal: ' + error.message);
            }

            if ('serviceWorker' in navigator) {
                try {
                    const regs = await navigator.serviceWorker.getRegistrations();
                    for (const reg of regs) {
                        await reg.unregister();
                    }
                    appendLog('Service worker berhasil dihapus: ' + regs.length);
                } catch (error) {
                    appendLog('Gagal hapus service worker: ' + error.message);
                }
            } else {
                appendLog('Browser ini tidak memakai service worker.');
            }

            if ('caches' in window) {
                try {
                    const keys = await caches.keys();
                    for (const key of keys) {
                        await caches.delete(key);
                    }
                    appendLog('Cache Storage berhasil dihapus: ' + keys.length);
                } catch (error) {
                    appendLog('Gagal hapus Cache Storage: ' + error.message);
                }
            } else {
                appendLog('Cache Storage tidak tersedia di browser ini.');
            }

            appendLog('Selesai. Sekarang reload aplikasi dari tombol di bawah.');
        }

        document.getElementById('btnClearCache').addEventListener('click', clearBrowserCache);
        document.getElementById('btnReloadApp').addEventListener('click', () => {
            window.location.href = '<?php echo $baseUrl; ?>/agen/?t=' + Date.now();
        });
    </script>
</body>
</html>
