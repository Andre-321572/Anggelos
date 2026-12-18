<?php

namespace App\Http\Controllers;

use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Sert les styles, icônes et polices de public/ quand le serveur web ne les
 * trouve pas lui-même. C'est le cas quand le sous-domaine pointe sur un autre
 * dossier que public/ (seul son index.php charge l'application) : la requête
 * arrive alors jusqu'à Laravel, qui renvoie le fichier depuis public/.
 */
class PublicAssetController extends Controller
{
    private const TYPES = [
        'css' => 'text/css; charset=utf-8',
        'js' => 'application/javascript; charset=utf-8',
        'map' => 'application/json',
        'woff2' => 'font/woff2',
        'woff' => 'font/woff',
        'ttf' => 'font/ttf',
        'svg' => 'image/svg+xml',
        'png' => 'image/png',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'gif' => 'image/gif',
        'webp' => 'image/webp',
        'ico' => 'image/x-icon',
    ];

    // Fichiers envoyés par les utilisateurs (photos du dossier, preuves, signatures)
    private const UPLOAD_TYPES = ['png', 'jpg', 'jpeg', 'webp', 'gif'];

    public function show(string $asset): BinaryFileResponse
    {
        $file = $this->resolve(public_path(), $asset);

        $type = self::TYPES[strtolower(pathinfo($file, PATHINFO_EXTENSION))] ?? null;
        if (!$type) {
            abort(404);
        }

        return response()->file($file, [
            'Content-Type' => $type,
            'Cache-Control' => 'public, max-age=604800',
        ]);
    }

    /**
     * Équivalent de « php artisan storage:link » quand le lien symbolique n'est pas
     * joignable : /storage/… renvoie l'image depuis storage/app/public.
     */
    public function storage(string $path): BinaryFileResponse
    {
        $file = $this->resolve(Storage::disk('public')->path(''), $path);

        $extension = strtolower(pathinfo($file, PATHINFO_EXTENSION));
        if (!in_array($extension, self::UPLOAD_TYPES, true)) {
            abort(404);
        }

        return response()->file($file, [
            'Content-Type' => self::TYPES[$extension],
            'Cache-Control' => 'private, max-age=86400',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    // Uniquement un fichier réel, situé dans le dossier racine donné
    private function resolve(string $rootPath, string $relative): string
    {
        $root = realpath($rootPath);
        $file = realpath(rtrim($rootPath, '\\/') . DIRECTORY_SEPARATOR . $relative);

        if (!$root || !$file || !is_file($file) || !str_starts_with($file, $root . DIRECTORY_SEPARATOR)) {
            abort(404);
        }

        return $file;
    }
}
