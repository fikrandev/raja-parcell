<?php
/**
 * Account - Profile API
 * GET /api/account/profile.php - Get profile
 * POST /api/account/profile.php - Update profile (owner: username; agen: name, phone, region_name, address)
 * Auth: Any authenticated user
 */

require_once __DIR__ . '/../middleware.php';
require_once __DIR__ . '/../schema.php';

$user = getAuthUser();
$db = getDB();
ensureUserRegionSchema($db);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $db->prepare("SELECT id, name, phone, region_name, address, username, role, photo, created_at FROM users WHERE id = ?");
    $stmt->execute([$user['id']]);
    $profile = $stmt->fetch();
    $profile['photo'] = $profile['photo'] ? (BASE_URL . '/assets/uploads/' . $profile['photo']) : null;

    // Get packages if agen
    if ($profile['role'] === 'agen') {
        $stmt2 = $db->prepare("
            SELECT 
                pp.id,
                pp.name,
                pp.price,
                pp.price as target_amount,
                COALESCE(SUM(CASE WHEN d.status = 'verified' THEN d.amount ELSE 0 END), 0) as total_deposited
            FROM agent_packages ap 
            JOIN parcel_packages pp ON ap.package_id = pp.id 
            LEFT JOIN deposits d 
                ON d.agent_id = ap.agent_id
                AND d.package_id = ap.package_id
            WHERE ap.agent_id = ?
            GROUP BY pp.id, pp.name, pp.price
        ");
        $stmt2->execute([$user['id']]);
        $profile['packages'] = $stmt2->fetchAll();

        foreach ($profile['packages'] as &$package) {
            $package['price'] = floatval($package['price']);
            $package['target_amount'] = floatval($package['target_amount']);
            $package['total_deposited'] = floatval($package['total_deposited']);
            $package['remaining'] = max(0, $package['target_amount'] - $package['total_deposited']);
        }
    }

    jsonResponse(['success' => true, 'data' => $profile]);

} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = getInput();
    
    if ($user['role'] === 'owner') {
        // Owner can update username
        if (isset($input['username'])) {
            $stmt = $db->prepare("SELECT id FROM users WHERE username = ? AND id != ?");
            $stmt->execute([trim($input['username']), $user['id']]);
            if ($stmt->fetch()) {
                jsonResponse(['success' => false, 'message' => 'Username sudah digunakan'], 400);
            }
            $stmt = $db->prepare("UPDATE users SET username = ?, name = ? WHERE id = ?");
            $stmt->execute([trim($input['username']), trim($input['name'] ?? $user['name']), $user['id']]);
        }
    } else {
        // Agen can update name, phone, region_name, address
        $stmt = $db->prepare("UPDATE users SET name = ?, phone = ?, region_name = ?, address = ? WHERE id = ?");
        $stmt->execute([
            trim($input['name'] ?? ''),
            trim($input['phone'] ?? ''),
            trim($input['region_name'] ?? ''),
            trim($input['address'] ?? ''),
            $user['id']
        ]);
    }

    jsonResponse(['success' => true, 'message' => 'Profil berhasil diperbarui']);

} else {
    jsonResponse(['success' => false, 'message' => 'Method not allowed'], 405);
}
