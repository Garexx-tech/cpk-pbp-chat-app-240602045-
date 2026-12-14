<?php

declare(strict_types=1);

namespace Controllers;

use Models\User;
use function Lib\responseJson;

class UserController
{
    public static function requireAuth(): array
    {
        $userId = null;

        if (!empty($_SESSION['user_id'])) {
            $userId = (int) $_SESSION['user_id'];
        } elseif (!empty($_SERVER['HTTP_X_USER_ID']) && is_numeric($_SERVER['HTTP_X_USER_ID'])) {
            $userId = (int) $_SERVER['HTTP_X_USER_ID'];
        }

        if ($userId === null || $userId <= 0) {
            responseJson(statusCode: 401, message: 'Unauthorized. Silakan login terlebih dahulu.');
        }

        User::touchLastSeen($userId);
        $user = User::findById($userId);
        if ($user === null) {
            unset($_SESSION['user_id']);
            responseJson(statusCode: 401, message: 'Sesi tidak valid atau akun tidak ditemukan.');
        }

        return $user;
    }

    public static function register(): void
    {
        $data = self::getJsonOrFormInput();
        $name = trim((string) ($data['name'] ?? ''));
        $phone = self::sanitizePhone((string) ($data['phone'] ?? ''));

        if ($name === '' || mb_strlen($name) < 2) {
            responseJson(statusCode: 422, message: 'Nama lengkap minimal 2 karakter.');
        }

        if ($phone === '' || strlen($phone) < 8) {
            responseJson(statusCode: 422, message: 'Nomor telepon tidak valid (minimal 8 digit).');
        }

        if (User::findByPhone($phone) !== null) {
            responseJson(statusCode: 409, message: 'Nomor telepon sudah terdaftar. Silakan login.');
        }

        $user = User::create($name, $phone);
        $_SESSION['user_id'] = (int) $user['id'];

        responseJson(
            data: ['user' => $user],
            statusCode: 201,
            message: 'Registrasi berhasil'
        );
    }

    public static function login(): void
    {
        $data = self::getJsonOrFormInput();
        $phone = self::sanitizePhone((string) ($data['phone'] ?? ''));

        if ($phone === '') {
            responseJson(statusCode: 422, message: 'Nomor telepon wajib diisi.');
        }

        $user = User::findByPhone($phone);
        if ($user === null) {
            responseJson(statusCode: 404, message: 'Nomor telepon belum terdaftar.');
        }

        $_SESSION['user_id'] = (int) $user['id'];
        User::touchLastSeen((int) $user['id']);
        $user = User::findById((int) $user['id']) ?? $user;

        responseJson(
            data: ['user' => $user],
            message: 'Login berhasil'
        );
    }

    public static function me(): void
    {
        $user = self::requireAuth();
        responseJson(data: ['user' => $user], message: 'Sesi aktif');
    }

    public static function logout(): void
    {
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                time() - 42000,
                $params['path'],
                $params['domain'],
                $params['secure'],
                $params['httponly']
            );
        }
        session_destroy();

        responseJson(message: 'Logout berhasil');
    }

    public static function updateProfile(): void
    {
        $currentUser = self::requireAuth();
        $userId = (int) $currentUser['id'];

        $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
        $name = '';
        $bio = '';
        $avatarUrl = null;

        if (str_contains($contentType, 'multipart/form-data')) {
            $name = trim((string) ($_POST['name'] ?? ''));
            $bio = trim((string) ($_POST['bio'] ?? $currentUser['bio'] ?? 'Ada'));

            if (isset($_FILES['avatar']) && $_FILES['avatar']['error'] === UPLOAD_ERR_OK) {
                $avatarUrl = self::handleAvatarUpload($_FILES['avatar'], $userId);
            }
        } else {
            $data = self::getJsonOrFormInput();
            $name = trim((string) ($data['name'] ?? ''));
            $bio = trim((string) ($data['bio'] ?? $currentUser['bio'] ?? 'Ada'));
        }

        if ($name === '' || mb_strlen($name) < 2) {
            responseJson(statusCode: 422, message: 'Nama tampilan minimal 2 karakter.');
        }

        if ($bio === '') {
            $bio = 'Ada';
        }

        $updatedUser = User::updateProfile($userId, $name, mb_substr($bio, 0, 150), $avatarUrl);

        responseJson(
            data: ['user' => $updatedUser],
            message: 'Profil berhasil diperbarui'
        );
    }

    public static function listDirectory(): void
    {
        $currentUser = self::requireAuth();
        $users = User::listAllExcept((int) $currentUser['id']);

        responseJson(
            data: ['users' => $users],
            message: 'Daftar pengguna berhasil dimuat'
        );
    }

    private static function handleAvatarUpload(array $file, int $userId): string
    {
        $allowedMimes = [
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
        ];

        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($file['tmp_name']);

        if (!isset($allowedMimes[$mime])) {
            responseJson(statusCode: 422, message: 'Format foto harus JPG, PNG, atau WEBP.');
        }

        if ($file['size'] > 2 * 1024 * 1024) {
            responseJson(statusCode: 422, message: 'Ukuran foto maksimal 2MB.');
        }

        $uploadDir = dirname(__DIR__) . '/uploads';
        if (!is_dir($uploadDir)) {
            mkdir($uploadDir, 0775, true);
        }

        $filename = sprintf('avatar_%d_%d.%s', $userId, time(), $allowedMimes[$mime]);
        $destination = $uploadDir . '/' . $filename;

        if (!move_uploaded_file($file['tmp_name'], $destination)) {
            responseJson(statusCode: 500, message: 'Gagal menyimpan foto profil.');
        }

        $scriptDir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '')), '/');
        return $scriptDir . '/uploads/' . $filename;
    }

    private static function getJsonOrFormInput(): array
    {
        $input = file_get_contents('php://input');
        if ($input !== false && trim($input) !== '') {
            $decoded = json_decode($input, true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }
        return $_POST;
    }

    private static function sanitizePhone(string $phone): string
    {
        return preg_replace('/[^0-9+]/', '', trim($phone)) ?? '';
    }
}