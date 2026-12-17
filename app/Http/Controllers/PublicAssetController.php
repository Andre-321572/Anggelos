<?php

namespace App\Http\Controllers;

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

    public function show(string $asset): BinaryFileResponse
    {
        $root = realpath(public_path());
        $file = realpath(public_path($asset));

        // Uniquement un fichier réel, situé dans public/, d'un type autorisé
        if (!$root || !$file || !is_file($file) || !str_starts_with($file, $root . DIRECTORY_SEPARATOR)) {
            abort(404);
        }

        $type = self::TYPES[strtolower(pathinfo($file, PATHINFO_EXTENSION))] ?? null;
        if (!$type) {
            abort(404);
        }

        return response()->file($file, [
            'Content-Type' => $type,
            'Cache-Control' => 'public, max-age=604800',
        ]);
    }
}
