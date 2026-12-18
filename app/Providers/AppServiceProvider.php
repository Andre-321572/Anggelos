<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureRateLimiting();
    }

    /**
     * Limites anti-abus (brute force, credential stuffing, spam API).
     */
    private function configureRateLimiting(): void
    {
        // Toute l'API : 60 requêtes/minute par utilisateur connecté, sinon par IP
        RateLimiter::for('api', function (Request $request) {
            // Suivi en direct, discussion et appels interrogent le serveur toutes les quelques secondes
            return Limit::perMinute(180)->by($request->user()?->id ?: $request->ip());
        });

        // Connexion & inscription : 5 essais/minute par email+IP, 30/minute par IP
        // (seuil IP volontairement large : les opérateurs mobiles partagent souvent une IP)
        RateLimiter::for('auth', function (Request $request) {
            return [
                Limit::perMinute(5)->by(Str::lower((string) $request->input('email')) . '|' . $request->ip()),
                Limit::perMinute(30)->by($request->ip()),
            ];
        });

        // Validation OTP : 5 essais par course et par livreur toutes les 15 minutes
        // (deviner un code à 4 chiffres prendrait alors plusieurs jours)
        RateLimiter::for('otp', function (Request $request) {
            return Limit::perMinutes(15, 5)->by($request->user()?->id . '|' . $request->route('id'));
        });
    }
}
