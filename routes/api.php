<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ClientDeliveryController;
use App\Http\Controllers\Api\DeliveryChatController;
use App\Http\Controllers\Api\CourierController;
use App\Http\Controllers\Api\MerchantApiController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\RouteController;
use App\Http\Controllers\DeployController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes - Anggelos Delivery System
|--------------------------------------------------------------------------
*/

Route::prefix('v1')->group(function () {
    // Écoute d'une note vocale : adresse avec jeton secret (lecteur audio sans en-tête d'authentification)
    Route::get('/chat/audio/{message}/{token}', [DeliveryChatController::class, 'audio'])
        ->middleware('throttle:120,1')
        ->name('chat.audio');

    // Itinéraire par la route pour les cartes (appelé depuis la carte, sans jeton)
    Route::get('/route', [RouteController::class, 'show'])
        ->middleware('throttle:60,1')
        ->name('route.show');

    // Authentification publique (limitée contre le brute force)
    Route::middleware('throttle:auth')->group(function () {
        Route::post('/register/client', [AuthController::class, 'registerClient']);
        Route::post('/register/courier', [AuthController::class, 'registerCourier']);
        Route::post('/login', [AuthController::class, 'login']);
    });

    // Routes protégées par Sanctum
    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::post('/user/push-token', [AuthController::class, 'savePushToken']);

        // Discussion livreur ↔ client qui a commandé : messages, notes vocales, appels
        Route::get('/chat/inbox', [DeliveryChatController::class, 'inbox']);
        Route::get('/chat/call-config', [DeliveryChatController::class, 'callConfig']);
        Route::get('/deliveries/{id}/messages', [DeliveryChatController::class, 'messages']);
        Route::post('/deliveries/{id}/messages', [DeliveryChatController::class, 'sendText']);
        Route::post('/deliveries/{id}/messages/voice', [DeliveryChatController::class, 'sendVoice']);
        Route::post('/deliveries/{id}/calls', [DeliveryChatController::class, 'startCall']);
        Route::get('/calls/{call}', [DeliveryChatController::class, 'showCall']);
        Route::post('/calls/{call}/answer', [DeliveryChatController::class, 'answerCall']);
        Route::post('/calls/{call}/decline', [DeliveryChatController::class, 'declineCall']);
        Route::post('/calls/{call}/end', [DeliveryChatController::class, 'endCall']);
        Route::post('/user/profile', [AuthController::class, 'updateProfile']);
        Route::post('/user/change-password', [AuthController::class, 'changePassword']);

        // Moyens de paiement disponibles (Espèces, Mixx by Yas, Moov Money)
        Route::get('/payment-methods', [PaymentController::class, 'methods']);

        // Routes Client
        Route::prefix('client')->group(function () {
            Route::post('/deliveries/estimate-price', [ClientDeliveryController::class, 'estimatePrice']);
            Route::post('/deliveries', [ClientDeliveryController::class, 'createDelivery']);
            Route::post('/deliveries/batch', [ClientDeliveryController::class, 'createBatchDeliveries']);
            Route::get('/deliveries', [ClientDeliveryController::class, 'myDeliveries']);
            Route::get('/deliveries/{id}', [ClientDeliveryController::class, 'showDelivery']);
            Route::post('/deliveries/{id}/cancel', [ClientDeliveryController::class, 'cancelDelivery']);
            Route::post('/deliveries/{id}/rate', [ClientDeliveryController::class, 'rateDelivery']);
        });

        // Routes Marchand E-Commerce (Gestion des Clés API & Webhooks)
        Route::prefix('merchant')->group(function () {
            Route::post('/keys', [MerchantApiController::class, 'generateApiKey']);
            Route::get('/keys', [MerchantApiController::class, 'getApiKey']);
        });

        // Routes Livreur
        Route::prefix('courier')->group(function () {
            Route::post('/toggle-online', [CourierController::class, 'toggleOnline']);
            Route::post('/update-location', [CourierController::class, 'updateLocation']);
            Route::get('/available-orders', [CourierController::class, 'availableOrders']);
            Route::post('/deliveries/{id}/accept', [CourierController::class, 'acceptDelivery']);
            Route::post('/deliveries/{id}/update-status', [CourierController::class, 'updateDeliveryStatus']);
            Route::post('/deliveries/{id}/complete-otp', [CourierController::class, 'completeDeliveryWithOtp'])
                ->middleware('throttle:otp');
            Route::get('/deliveries/{id}/payment', [CourierController::class, 'paymentStatus']);
            Route::post('/deliveries/{id}/payment/cash', [CourierController::class, 'confirmCashPayment']);
            Route::post('/deliveries/{id}/payment/mobile-money', [CourierController::class, 'requestMobileMoneyPayment']);
            Route::get('/my-deliveries', [CourierController::class, 'myDeliveries']);
            Route::get('/wallet', [CourierController::class, 'getWallet']);
            Route::post('/wallet/settings', [CourierController::class, 'updateWalletSettings']);
            Route::post('/wallet/payout', [CourierController::class, 'requestPayout']);
        });
    });

    // Notification de paiement PayGate Global (à déclarer dans le tableau de bord marchand)
    Route::post('/payments/paygate/callback', [PaymentController::class, 'paygateCallback'])
        ->name('payments.paygate.callback');

    // Endpoints API Marchand publics sécurisés par Header X-Api-Key
    Route::prefix('merchant-api')->group(function () {
        Route::post('/deliveries', [MerchantApiController::class, 'createDeliveryFromApi']);
        Route::get('/deliveries/{trackingCode}', [MerchantApiController::class, 'getDeliveryStatusFromApi']);
    });
});

// Fin de déploiement (GitHub Actions) : migrations, protégé par ANGGELOS_DEPLOY_TOKEN
Route::post('/deploy/migrate', [DeployController::class, 'migrate'])->middleware('throttle:6,1');
