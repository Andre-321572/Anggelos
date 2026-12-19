<?php

use App\Http\Controllers\Admin\AdminDashboardController;
use App\Http\Controllers\Admin\ClientController;
use App\Http\Controllers\Admin\NotificationController;
use App\Http\Controllers\HomeController;
use Illuminate\Support\Facades\Route;

// Page d'accueil publique & téléchargement de l'application Android
Route::get('/', [HomeController::class, 'index'])->name('home');
Route::get('/telecharger/android', [HomeController::class, 'downloadApk'])->name('download.apk');

// Images du site (public/images) : normalement servies directement par le serveur web.
// Chez LWS, une image tout juste déposée par FTP peut rester « introuvable » pour le
// serveur web pendant un long moment (cache), alors que PHP la voit déjà : la demande
// arrive alors ici et Laravel envoie le fichier lui-même. Sans session ni cookie, pour
// que la réponse puisse être mise en cache sans risque.
Route::get('/images/{file}', function (string $file) {
    $path = public_path('images/' . $file);
    abort_unless(is_file($path), 404);

    return response()->file($path, ['Cache-Control' => 'public, max-age=604800']);
})->where('file', '[A-Za-z0-9][A-Za-z0-9_-]*(\.[A-Za-z0-9_-]+)*\.(png|jpe?g|webp|gif|ico)')
    ->withoutMiddleware('web')
    ->name('site.image');

// Authentification Admin Web
Route::get('/admin/login', [AdminDashboardController::class, 'showLoginForm'])->name('admin.login');
Route::post('/admin/login', [AdminDashboardController::class, 'login'])->middleware('throttle:auth');
Route::post('/admin/logout', [AdminDashboardController::class, 'logout'])->name('admin.logout');
Route::get('/login', [AdminDashboardController::class, 'showLoginForm'])->name('login');

// Espace Admin Protégé
Route::middleware(['auth'])->prefix('admin')->name('admin.')->group(function () {
    Route::get('/dashboard', [AdminDashboardController::class, 'index'])->name('dashboard');
    Route::get('/couriers', [AdminDashboardController::class, 'couriers'])->name('couriers');
    Route::get('/couriers/{id}', [AdminDashboardController::class, 'showCourier'])->name('couriers.show');
    Route::post('/couriers/{id}/approve', [AdminDashboardController::class, 'approveCourier'])->name('couriers.approve');
    Route::post('/couriers/{id}/reject', [AdminDashboardController::class, 'rejectCourier'])->name('couriers.reject');
    Route::get('/deliveries', [AdminDashboardController::class, 'deliveries'])->name('deliveries');
    Route::get('/deliveries/{id}', [AdminDashboardController::class, 'showDelivery'])->name('deliveries.show');

    // Clients inscrits
    Route::get('/clients', [ClientController::class, 'index'])->name('clients');
    Route::get('/clients/{id}', [ClientController::class, 'show'])->name('clients.show');
    Route::post('/clients/{id}/toggle', [ClientController::class, 'toggle'])->name('clients.toggle');

    // Alertes (nouveau client, nouveau livreur à valider)
    Route::get('/notifications', [NotificationController::class, 'index'])->name('notifications');
    Route::get('/notifications/feed', [NotificationController::class, 'feed'])->name('notifications.feed');
    Route::post('/notifications/read-all', [NotificationController::class, 'readAll'])->name('notifications.read_all');
    Route::get('/notifications/{id}', [NotificationController::class, 'open'])->name('notifications.open');
    Route::get('/finance', [AdminDashboardController::class, 'finance'])->name('finance');
    Route::post('/payouts/{id}/approve', [AdminDashboardController::class, 'approvePayout'])->name('payouts.approve');
    Route::post('/payouts/{id}/reject', [AdminDashboardController::class, 'rejectPayout'])->name('payouts.reject');
    Route::get('/agencies', [AdminDashboardController::class, 'agencies'])->name('agencies');
    Route::post('/agencies', [AdminDashboardController::class, 'storeAgency'])->name('agencies.store');

    Route::get('/disputes', [AdminDashboardController::class, 'disputes'])->name('disputes');
    Route::post('/disputes/{id}/resolve', [AdminDashboardController::class, 'resolveDispute'])->name('disputes.resolve');

    Route::get('/merchants', [AdminDashboardController::class, 'merchants'])->name('merchants');
    Route::post('/merchants/{id}/toggle', [AdminDashboardController::class, 'toggleMerchantKey'])->name('merchants.toggle');

    Route::get('/pricing', [AdminDashboardController::class, 'pricingSettings'])->name('pricing');
    Route::post('/pricing', [AdminDashboardController::class, 'updatePricingSettings'])->name('pricing.update');

    Route::get('/reports', [AdminDashboardController::class, 'reports'])->name('reports');
    Route::get('/reports/export-csv', [AdminDashboardController::class, 'exportReportsCsv'])->name('reports.export');
});
