<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;

/**
 * Photos envoyées par l'application en texte (data URL base64) dans une requête JSON.
 *
 * Le pare-feu de l'hébergeur (LWS) refuse tout envoi de fichier classique (multipart)
 * avec une erreur 406, avant même que la requête n'arrive à Laravel. L'application
 * envoie donc ses photos en base64 ; elles sont converties ici en fichiers ordinaires,
 * validés et stockés exactement comme un envoi de fichier.
 */
final class Base64Uploads
{
    /** Texte base64 le plus long accepté (environ 15 Mo de photo). */
    private const MAX_LENGTH = 20 * 1024 * 1024;

    private const EXTENSIONS = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];

    /**
     * Remplace, pour chaque champ donné, le texte base64 par le fichier correspondant.
     * Un texte illisible est laissé tel quel : la règle de validation `image` le refuse.
     */
    public static function apply(Request $request, array $fields): void
    {
        foreach ($fields as $field) {
            $value = $request->input($field);
            if (!is_string($value) || $value === '') {
                continue;
            }

            $file = self::toFile($value, $field);
            if (!$file) {
                continue;
            }

            $request->request->remove($field);
            if ($request->isJson()) {
                $request->json()->remove($field);
            }
            $request->files->set($field, $file);
        }
    }

    private static function toFile(string $value, string $field): ?UploadedFile
    {
        if (strlen($value) > self::MAX_LENGTH) {
            return null;
        }

        if (preg_match('/^data:[\w.+\/-]+;base64,/', $value, $prefix)) {
            $value = substr($value, strlen($prefix[0]));
        }

        $binary = base64_decode(preg_replace('/\s+/', '', $value), true);
        if ($binary === false || $binary === '') {
            return null;
        }

        $mime = (new \finfo(FILEINFO_MIME_TYPE))->buffer($binary);
        $extension = self::EXTENSIONS[$mime] ?? null;
        if (!$extension) {
            return null;
        }

        $path = tempnam(sys_get_temp_dir(), 'b64');
        if ($path === false || file_put_contents($path, $binary) === false) {
            return null;
        }
        app()->terminating(fn () => @unlink($path));

        // Mode « test » : le fichier ne vient pas d'un envoi PHP classique (is_uploaded_file)
        return new UploadedFile($path, $field . '.' . $extension, $mime, null, true);
    }
}
