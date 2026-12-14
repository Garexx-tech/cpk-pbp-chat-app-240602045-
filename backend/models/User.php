<?php

declare(strict_types=1);

namespace Models;

use Lib\DB;

class User
{
    public static function touchLastSeen(int $userId): void
    {
        $db = DB::getInstance();
        $stmt = $db->prepare('UPDATE users SET last_seen = CURRENT_TIMESTAMP WHERE id = :id');
        $stmt->execute([':id' => $userId]);
    }

    public static function findById(int $id): ?array
    {
        $db = DB::getInstance();
        $stmt = $db->prepare(
            'SELECT id, name, phone, profile_picture, bio, last_seen,
                    (last_seen IS NOT NULL AND TIMESTAMPDIFF(SECOND, last_seen, NOW()) <= 15) AS is_online,
                    created_at
             FROM users
             WHERE id = :id AND deleted_at IS NULL
             LIMIT 1'
        );
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch(\PDO::FETCH_ASSOC);

        return $row ?: null;
    }

    public static function findByPhone(string $phone): ?array
    {
        $db = DB::getInstance();
        $stmt = $db->prepare(
            'SELECT id, name, phone, profile_picture, bio, last_seen,
                    (last_seen IS NOT NULL AND TIMESTAMPDIFF(SECOND, last_seen, NOW()) <= 15) AS is_online,
                    created_at
             FROM users
             WHERE phone = :phone AND deleted_at IS NULL
             LIMIT 1'
        );
        $stmt->execute([':phone' => $phone]);
        $row = $stmt->fetch(\PDO::FETCH_ASSOC);

        return $row ?: null;
    }

    public static function create(string $name, string $phone): array
    {
        $db = DB::getInstance();
        $defaultAvatar = 'https://ui-avatars.com/api/?background=00a884&color=fff&name=' . urlencode($name);

        $stmt = $db->prepare(
            'INSERT INTO users (name, phone, profile_picture, bio, last_seen)
             VALUES (:name, :phone, :profile_picture, :bio, CURRENT_TIMESTAMP)'
        );
        $stmt->execute([
            ':name' => $name,
            ':phone' => $phone,
            ':profile_picture' => $defaultAvatar,
            ':bio' => 'Ada',
        ]);

        $id = (int) $db->lastInsertId();
        return self::findById($id) ?? [];
    }

    public static function updateProfile(int $id, string $name, string $bio, ?string $profilePicture = null): array
    {
        $db = DB::getInstance();

        if ($profilePicture !== null) {
            $stmt = $db->prepare(
                'UPDATE users
                 SET name = :name, bio = :bio, profile_picture = :profile_picture, last_seen = CURRENT_TIMESTAMP
                 WHERE id = :id AND deleted_at IS NULL'
            );
            $stmt->execute([
                ':name' => $name,
                ':bio' => $bio,
                ':profile_picture' => $profilePicture,
                ':id' => $id,
            ]);
        } else {
            $stmt = $db->prepare(
                'UPDATE users
                 SET name = :name, bio = :bio, last_seen = CURRENT_TIMESTAMP
                 WHERE id = :id AND deleted_at IS NULL'
            );
            $stmt->execute([
                ':name' => $name,
                ':bio' => $bio,
                ':id' => $id,
            ]);
        }

        return self::findById($id) ?? [];
    }

    public static function listAllExcept(int $excludeUserId): array
    {
        $db = DB::getInstance();
        $stmt = $db->prepare(
            'SELECT id, name, phone, profile_picture, bio, last_seen,
                    (last_seen IS NOT NULL AND TIMESTAMPDIFF(SECOND, last_seen, NOW()) <= 15) AS is_online
             FROM users
             WHERE id != :id AND deleted_at IS NULL
             ORDER BY name ASC'
        );
        $stmt->execute([':id' => $excludeUserId]);

        return $stmt->fetchAll(\PDO::FETCH_ASSOC);
    }
}