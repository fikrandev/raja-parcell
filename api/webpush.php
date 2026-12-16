<?php
/**
 * Pure PHP Web Push Helper (RFC 8291 aes128gcm + RFC 8292 VAPID ES256)
 * Works on Windows XAMPP & Linux VPS with built-in OpenSSL + cURL (zero Composer dependency).
 */

require_once __DIR__ . '/../config/app.php';
require_once __DIR__ . '/schema.php';

function rp_b64url_encode(string $data): string {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function rp_b64url_decode(string $data): string {
    $remainder = strlen($data) % 4;
    if ($remainder) {
        $data .= str_repeat('=', 4 - $remainder);
    }
    $decoded = base64_decode(strtr($data, '-_', '+/'), true);
    return $decoded === false ? '' : $decoded;
}

function rp_openssl_config_options(): array {
    $opts = [
        'curve_name' => 'prime256v1',
        'private_key_type' => OPENSSL_KEYTYPE_EC,
    ];

    if (stripos(PHP_OS_FAMILY, 'Windows') !== false) {
        $candidates = [
            getenv('OPENSSL_CONF') ?: '',
            dirname(PHP_BINARY) . '/extras/ssl/openssl.cnf',
            dirname(dirname(PHP_BINARY)) . '/apache/conf/openssl.cnf',
            'E:/xampp/apache/conf/openssl.cnf',
            'C:/xampp/apache/conf/openssl.cnf',
            'E:/xampp/php/extras/ssl/openssl.cnf',
            'C:/xampp/php/extras/ssl/openssl.cnf',
        ];
        foreach ($candidates as $path) {
            if ($path !== '' && file_exists($path)) {
                $opts['config'] = $path;
                break;
            }
        }
    }

    return $opts;
}

function rp_create_p256_keypair(): array {
    $opts = rp_openssl_config_options();
    $res = openssl_pkey_new($opts);
    if (!$res && isset($opts['config'])) {
        unset($opts['config']);
        $res = openssl_pkey_new($opts);
    }
    if (!$res) {
        throw new RuntimeException('Gagal membuat keypair EC P-256: ' . (openssl_error_string() ?: 'OpenSSL error'));
    }

    $details = openssl_pkey_get_details($res);
    if (!$details || empty($details['ec']['x']) || empty($details['ec']['y'])) {
        throw new RuntimeException('Detail keypair EC P-256 tidak valid');
    }

    $x = str_pad($details['ec']['x'], 32, "\x00", STR_PAD_LEFT);
    $y = str_pad($details['ec']['y'], 32, "\x00", STR_PAD_LEFT);
    $publicRaw = "\x04" . $x . $y;

    $privatePem = '';
    if (!openssl_pkey_export($res, $privatePem, null, $opts)) {
        if (!openssl_pkey_export($res, $privatePem)) {
            throw new RuntimeException('Gagal mengekspor private key EC P-256');
        }
    }

    return [
        'resource' => $res,
        'public_raw' => $publicRaw,
        'public_b64url' => rp_b64url_encode($publicRaw),
        'private_pem' => $privatePem,
    ];
}

function rp_p256_public_raw_to_pem(string $raw65): string {
    if (strlen($raw65) !== 65 || ord($raw65[0]) !== 0x04) {
        throw new RuntimeException('Format p256dh public key tidak valid');
    }
    // SubjectPublicKeyInfo DER header for uncompressed EC prime256v1 public key
    $derHeader = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200');
    $der = $derHeader . $raw65;
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

function rp_der_sig_to_p1363(string $der): string {
    $pos = 0;
    $len = strlen($der);
    if ($len < 8 || ord($der[$pos++]) !== 0x30) {
        throw new RuntimeException('Signature DER tidak valid');
    }
    $seqLen = ord($der[$pos++]);
    if ($seqLen & 0x80) {
        $pos += ($seqLen & 0x7f);
    }

    if (ord($der[$pos++]) !== 0x02) {
        throw new RuntimeException('Signature DER R tidak valid');
    }
    $rLen = ord($der[$pos++]);
    $r = substr($der, $pos, $rLen);
    $pos += $rLen;

    if (ord($der[$pos++]) !== 0x02) {
        throw new RuntimeException('Signature DER S tidak valid');
    }
    $sLen = ord($der[$pos++]);
    $s = substr($der, $pos, $sLen);

    $r = ltrim($r, "\x00");
    $s = ltrim($s, "\x00");
    $r = str_pad(substr($r, -32), 32, "\x00", STR_PAD_LEFT);
    $s = str_pad(substr($s, -32), 32, "\x00", STR_PAD_LEFT);

    return $r . $s;
}

function rp_get_vapid_keys(PDO $db): array {
    $stmt = $db->prepare("
        SELECT setting_key, setting_value
        FROM settings
        WHERE setting_key IN ('vapid_public_key', 'vapid_private_pem', 'vapid_subject')
    ");
    $stmt->execute();
    $map = [];
    foreach ($stmt->fetchAll() as $row) {
        $map[$row['setting_key']] = (string) ($row['setting_value'] ?? '');
    }

    $publicKey = trim($map['vapid_public_key'] ?? '');
    $privatePem = trim($map['vapid_private_pem'] ?? '');
    $subject = trim($map['vapid_subject'] ?? '');

    if ($subject === '') {
        $envSubject = getenv('VAPID_SUBJECT');
        $subject = ($envSubject !== false && trim($envSubject) !== '')
            ? trim($envSubject)
            : 'mailto:admin@rajaparcel.app';
    }

    if ($publicKey === '' || $privatePem === '' || !openssl_pkey_get_private($privatePem)) {
        $generated = rp_create_p256_keypair();
        $publicKey = $generated['public_b64url'];
        $privatePem = $generated['private_pem'];

        $upsert = $db->prepare("
            INSERT INTO settings (setting_key, setting_value)
            VALUES (?, ?)
            ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)
        ");
        $upsert->execute(['vapid_public_key', $publicKey]);
        $upsert->execute(['vapid_private_pem', $privatePem]);
        $upsert->execute(['vapid_subject', $subject]);
    }

    return [
        'public_key' => $publicKey,
        'private_pem' => $privatePem,
        'subject' => $subject,
    ];
}

function rp_build_vapid_header(string $endpoint, array $vapid): string {
    $parts = parse_url($endpoint);
    if (!$parts || empty($parts['scheme']) || empty($parts['host'])) {
        throw new RuntimeException('Endpoint push tidak valid');
    }

    $aud = $parts['scheme'] . '://' . $parts['host'];
    if (!empty($parts['port'])) {
        $aud .= ':' . $parts['port'];
    }

    $header = rp_b64url_encode(json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
    $payload = rp_b64url_encode(json_encode([
        'aud' => $aud,
        'exp' => time() + (12 * 3600),
        'sub' => $vapid['subject'],
    ], JSON_UNESCAPED_SLASHES));

    $signingInput = $header . '.' . $payload;
    $privKey = openssl_pkey_get_private($vapid['private_pem']);
    if (!$privKey) {
        throw new RuntimeException('VAPID private key tidak valid');
    }

    $derSig = '';
    if (!openssl_sign($signingInput, $derSig, $privKey, OPENSSL_ALGO_SHA256)) {
        throw new RuntimeException('Gagal menandatangani VAPID JWT');
    }

    $rawSig = rp_der_sig_to_p1363($derSig);
    $jwt = $signingInput . '.' . rp_b64url_encode($rawSig);

    return 'vapid t=' . $jwt . ', k=' . $vapid['public_key'];
}

function rp_encrypt_webpush_payload(string $payloadJson, string $clientPublicB64Url, string $authSecretB64Url): string {
    if (!function_exists('openssl_pkey_derive')) {
        throw new RuntimeException('Fungsi openssl_pkey_derive tidak tersedia di server');
    }

    $clientPublicRaw = rp_b64url_decode($clientPublicB64Url);
    $authSecret = rp_b64url_decode($authSecretB64Url);

    if (strlen($clientPublicRaw) !== 65 || ord($clientPublicRaw[0]) !== 0x04) {
        throw new RuntimeException('Key p256dh tidak valid');
    }
    if (strlen($authSecret) !== 16) {
        throw new RuntimeException('Key auth tidak valid');
    }

    $clientPubPem = rp_p256_public_raw_to_pem($clientPublicRaw);
    $clientPubRes = openssl_pkey_get_public($clientPubPem);
    if (!$clientPubRes) {
        throw new RuntimeException('Gagal membaca public key client');
    }

    $serverKeys = rp_create_p256_keypair();
    $serverPublicRaw = $serverKeys['public_raw'];

    $sharedSecret = openssl_pkey_derive($clientPubRes, $serverKeys['resource'], 32);
    if ($sharedSecret === false || $sharedSecret === '') {
        throw new RuntimeException('Gagal menghitung ECDH shared secret');
    }
    $sharedSecret = str_pad($sharedSecret, 32, "\x00", STR_PAD_LEFT);

    $salt = random_bytes(16);

    // RFC 8291 Section 3.3 - HKDF for IKM
    $prkKey = hash_hmac('sha256', $sharedSecret, $authSecret, true);
    $keyInfo = "WebPush: info\x00" . $clientPublicRaw . $serverPublicRaw;
    $ikm = substr(hash_hmac('sha256', $keyInfo . "\x01", $prkKey, true), 0, 32);

    // RFC 8291 Section 3.4 - HKDF for CEK and Nonce
    $prk = hash_hmac('sha256', $ikm, $salt, true);
    $cek = substr(hash_hmac('sha256', "Content-Encoding: aes128gcm\x00\x01", $prk, true), 0, 16);
    $nonce = substr(hash_hmac('sha256', "Content-Encoding: nonce\x00\x01", $prk, true), 0, 12);

    // RFC 8188 single-record aes128gcm
    $plaintext = $payloadJson . "\x02";
    $tag = '';
    $ciphertext = openssl_encrypt($plaintext, 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag, '', 16);
    if ($ciphertext === false || strlen($tag) !== 16) {
        throw new RuntimeException('Gagal mengenkripsi payload Web Push');
    }

    $recordSize = pack('N', 4096);
    $header = $salt . $recordSize . chr(strlen($serverPublicRaw)) . $serverPublicRaw;

    return $header . $ciphertext . $tag;
}

function rp_send_single_webpush(array $subscription, array $payload, array $vapid): array {
    $endpoint = trim((string) ($subscription['endpoint'] ?? ''));
    if ($endpoint === '') {
        return ['ok' => false, 'status' => 0, 'expired' => false, 'error' => 'Endpoint kosong'];
    }

    if (!function_exists('curl_init')) {
        return ['ok' => false, 'status' => 0, 'expired' => false, 'error' => 'cURL tidak tersedia'];
    }

    try {
        $payloadJson = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $body = rp_encrypt_webpush_payload(
            $payloadJson,
            (string) ($subscription['p256dh'] ?? ''),
            (string) ($subscription['auth'] ?? '')
        );
        $authHeader = rp_build_vapid_header($endpoint, $vapid);
    } catch (Throwable $e) {
        return ['ok' => false, 'status' => 0, 'expired' => false, 'error' => $e->getMessage()];
    }

    $headers = [
        'Authorization: ' . $authHeader,
        'Content-Type: application/octet-stream',
        'Content-Encoding: aes128gcm',
        'Content-Length: ' . strlen($body),
        'TTL: 86400',
        'Urgency: high',
    ];

    $ch = curl_init($endpoint);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_SSL_VERIFYPEER => true,
    ]);

    $responseBody = curl_exec($ch);
    $curlErr = curl_error($ch);
    $httpCode = intval(curl_getinfo($ch, CURLINFO_HTTP_CODE));
    curl_close($ch);

    if ($responseBody === false && $httpCode === 0) {
        return ['ok' => false, 'status' => 0, 'expired' => false, 'error' => $curlErr ?: 'cURL gagal'];
    }

    $isSuccess = $httpCode >= 200 && $httpCode < 300;
    $isExpired = in_array($httpCode, [404, 410], true);

    return [
        'ok' => $isSuccess,
        'status' => $httpCode,
        'expired' => $isExpired,
        'error' => $isSuccess ? '' : ('HTTP ' . $httpCode . ($responseBody ? ': ' . substr((string) $responseBody, 0, 160) : '')),
    ];
}

function rp_send_push_to_subscriptions(PDO $db, array $subscriptions, array $payload): array {
    $result = ['total' => count($subscriptions), 'sent' => 0, 'failed' => 0, 'removed' => 0];
    if (empty($subscriptions)) {
        return $result;
    }

    try {
        $vapid = rp_get_vapid_keys($db);
    } catch (Throwable $e) {
        $result['failed'] = count($subscriptions);
        return $result;
    }

    $deleteStmt = $db->prepare("DELETE FROM push_subscriptions WHERE id = ?");

    foreach ($subscriptions as $sub) {
        $res = rp_send_single_webpush($sub, $payload, $vapid);
        if ($res['ok']) {
            $result['sent'] += 1;
        } else {
            $result['failed'] += 1;
            if (!empty($res['expired']) && !empty($sub['id'])) {
                try {
                    $deleteStmt->execute([intval($sub['id'])]);
                    $result['removed'] += 1;
                } catch (Throwable $ignored) {
                }
            }
        }
    }

    return $result;
}

function rp_send_push_to_role(PDO $db, string $role, array $payload): array {
    try {
        ensurePushSchema($db);
        $stmt = $db->prepare("
            SELECT ps.id, ps.endpoint, ps.p256dh, ps.auth
            FROM push_subscriptions ps
            JOIN users u ON u.id = ps.user_id AND u.status = 'active'
            WHERE ps.role = ?
        ");
        $stmt->execute([$role]);
        $subs = $stmt->fetchAll();
        return rp_send_push_to_subscriptions($db, $subs, $payload);
    } catch (Throwable $e) {
        return ['total' => 0, 'sent' => 0, 'failed' => 0, 'removed' => 0];
    }
}

function rp_send_push_to_user(PDO $db, int $userId, array $payload): array {
    try {
        ensurePushSchema($db);
        $stmt = $db->prepare("
            SELECT ps.id, ps.endpoint, ps.p256dh, ps.auth
            FROM push_subscriptions ps
            JOIN users u ON u.id = ps.user_id AND u.status = 'active'
            WHERE ps.user_id = ?
        ");
        $stmt->execute([$userId]);
        $subs = $stmt->fetchAll();
        return rp_send_push_to_subscriptions($db, $subs, $payload);
    } catch (Throwable $e) {
        return ['total' => 0, 'sent' => 0, 'failed' => 0, 'removed' => 0];
    }
}
