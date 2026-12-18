<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        // Styles, icônes et polices de public/ servis par Laravel si le serveur web ne les
        // trouve pas (sous-domaine pointant ailleurs que public/). Sans session ni cookie.
        then: function () {
            Illuminate\Support\Facades\Route::get('/{asset}', [App\Http\Controllers\PublicAssetController::class, 'show'])
                ->where('asset', '(css|vendor|fonts)/.+')
                ->name('public.asset');

            // Photos et signatures envoyées depuis l'application (storage/app/public)
            Illuminate\Support\Facades\Route::get('/storage/{path}', [App\Http\Controllers\PublicAssetController::class, 'storage'])
                ->where('path', '.+')
                ->name('public.storage');
        },
    )
    ->withMiddleware(function (Middleware $middleware) {
        // Applique le limiteur "api" (AppServiceProvider) à toutes les routes /api
        $middleware->throttleApi();

        $middleware->redirectTo(
            guests: '/admin/login',
            users: '/admin/dashboard'
        );
    })
    ->withExceptions(function (Exceptions $exceptions) {
        //
    })->create();
