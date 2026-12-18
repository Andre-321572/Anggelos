<?php

return [

    /*
    | Application Android téléchargeable depuis la page d'accueil.
    | Soit un chemin sous public/ (déposer le fichier par FTP dans
    | public/downloads/), soit une URL complète (ex. lien de build EAS).
    |
    | Par défaut : fichier APK du build EAS 5818a7bf (profil preview, canal preview,
    | commit 3a30b90 : déménagement, signature et notes, module d'alertes).
    | Expo supprime ce fichier le 1er janvier 2027 : avant cette date, déposer l'APK
    | dans public/downloads/anggelos.apk et remettre '/downloads/anggelos.apk' ici.
    */
    'apk_url' => env('ANGGELOS_APK_URL', 'https://expo.dev/artifacts/eas/J02B-dJUUthOaiyPPpQIVE9X7x5lgfF5mIqgmuug2hQ.apk'),
    'apk_version' => env('ANGGELOS_APK_VERSION', '1.0.0'),

    /*
    | Attribution des courses : rayon par défaut (modifiable par l'admin dans
    | "Tarification") et âge maximal de la position GPS d'un livreur.
    */
    'dispatch_radius_km' => (float) env('ANGGELOS_DISPATCH_RADIUS_KM', 5),

    /*
    | Appels dans l'application (WebRTC). Les serveurs STUN permettent aux deux
    | téléphones de se trouver ; un serveur TURN (relais) est nécessaire quand
    | l'opérateur mobile bloque la connexion directe. Pour en ajouter un :
    | ANGGELOS_TURN_URL=turn:serveur:3478,turns:serveur:443
    | ANGGELOS_TURN_USERNAME=...  ANGGELOS_TURN_CREDENTIAL=...
    */
    'webrtc' => [
        'ice_servers' => array_values(array_filter([
            ['urls' => ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']],
            env('ANGGELOS_TURN_URL') ? [
                'urls' => array_map('trim', explode(',', (string) env('ANGGELOS_TURN_URL'))),
                'username' => env('ANGGELOS_TURN_USERNAME'),
                'credential' => env('ANGGELOS_TURN_CREDENTIAL'),
            ] : null,
        ])),
    ],
    'location_max_age_minutes' => 10,
    // Alertes « nouvelle course » : l'application fermée n'envoie plus de position,
    // on se fie alors à la dernière position connue pendant ce délai
    'alert_location_max_age_minutes' => 120,

    /*
    | Itinéraire par la route affiché sur les cartes (service OSRM, données
    | OpenStreetMap). Le serveur public gratuit suffit au démarrage ; pour un
    | fort trafic, installer son propre OSRM et mettre son adresse ici.
    */
    'routing' => [
        'url' => env('ANGGELOS_ROUTING_URL', 'https://router.project-osrm.org'),
        'cache_hours' => 12,
        // Au-delà, la demande est refusée (pas d'itinéraire entre deux pays)
        'max_distance_km' => 300,
    ],

    /*
    | Clé secrète (32 caractères minimum) permettant au déploiement GitHub de
    | lancer les migrations sur le serveur sans accès SSH. Vide = désactivé.
    | La même valeur va dans le secret GitHub DEPLOY_TOKEN.
    */
    'deploy_token' => env('ANGGELOS_DEPLOY_TOKEN'),

];
