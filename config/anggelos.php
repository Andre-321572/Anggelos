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
    'location_max_age_minutes' => 10,

    /*
    | Clé secrète (32 caractères minimum) permettant au déploiement GitHub de
    | lancer les migrations sur le serveur sans accès SSH. Vide = désactivé.
    | La même valeur va dans le secret GitHub DEPLOY_TOKEN.
    */
    'deploy_token' => env('ANGGELOS_DEPLOY_TOKEN'),

];
