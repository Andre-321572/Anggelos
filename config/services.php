<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'token' => env('POSTMARK_TOKEN'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'resend' => [
        'key' => env('RESEND_KEY'),
    ],

    /*
    | PayGate Global (agrégateur Mobile Money au Togo). Le paiement Mobile Money
    | reste désactivé dans l'app tant que PAYGATE_AUTH_TOKEN n'est pas renseigné.
    | Les codes réseau sont à confirmer dans la documentation du tableau de bord
    | marchand PayGate (la documentation complète n'est pas publique).
    */
    'paygate' => [
        'auth_token' => env('PAYGATE_AUTH_TOKEN'),
        'base_url' => env('PAYGATE_BASE_URL', 'https://paygateglobal.com'),
        'networks' => [
            'mixx' => env('PAYGATE_NETWORK_MIXX', 'TMONEY'),
            'moov' => env('PAYGATE_NETWORK_MOOV', 'FLOOZ'),
        ],
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
