<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

/**
 * Tâches de fin de déploiement, appelées par GitHub Actions après l'envoi FTP
 * (l'hébergement n'offre pas forcément d'accès SSH pour lancer artisan).
 *
 * Protégé par ANGGELOS_DEPLOY_TOKEN : sans clé configurée (ou trop courte),
 * ou avec une mauvaise clé, l'adresse répond 404 comme si elle n'existait pas.
 */
class DeployController extends Controller
{
    public function migrate(Request $request)
    {
        $token = (string) config('anggelos.deploy_token');

        if (strlen($token) < 32 || !hash_equals($token, (string) $request->bearerToken())) {
            abort(404);
        }

        @set_time_limit(300);

        try {
            Artisan::call('migrate', ['--force' => true]);
            $report = ['migrate' => trim(Artisan::output())];
        } catch (Throwable $e) {
            Log::error('Migration après déploiement échouée', ['exception' => $e]);

            return response()->json([
                'ok' => false,
                'error' => Str::limit($e->getMessage(), 300),
            ], 500);
        }

        // Tâches secondaires : un échec ne doit pas faire échouer le déploiement
        foreach (['package:discover', 'view:clear'] as $command) {
            $report[$command] = $this->runQuietly($command);
        }

        if (!file_exists(public_path('storage'))) {
            $report['storage:link'] = $this->runQuietly('storage:link');
        }

        return response()->json(['ok' => true] + $report);
    }

    private function runQuietly(string $command): string
    {
        try {
            Artisan::call($command);

            return trim(Artisan::output()) ?: 'ok';
        } catch (Throwable $e) {
            return 'échec : ' . Str::limit($e->getMessage(), 200);
        }
    }
}
