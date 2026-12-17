<?php

namespace App\Http\Controllers;

use Illuminate\Support\Str;

class HomeController extends Controller
{
    /**
     * Page d'accueil publique.
     */
    public function index()
    {
        return view('home', [
            'apkVersion' => config('anggelos.apk_version'),
        ]);
    }

    /**
     * Téléchargement direct de l'application Android (APK).
     */
    public function downloadApk()
    {
        $url = (string) config('anggelos.apk_url');

        // APK hébergé ailleurs (ex. lien de build EAS)
        if (Str::startsWith($url, ['http://', 'https://'])) {
            return redirect()->away($url);
        }

        $path = public_path(ltrim($url, '/'));

        if (!is_file($path)) {
            return redirect()->to(route('home') . '#telecharger')->with('apk_unavailable', true);
        }

        return response()->download($path, 'Anggelos-' . config('anggelos.apk_version') . '.apk', [
            'Content-Type' => 'application/vnd.android.package-archive',
        ]);
    }
}
