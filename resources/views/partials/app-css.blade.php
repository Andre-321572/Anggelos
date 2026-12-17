{{-- Feuille Tailwind compilée (npm run css:build). Le paramètre ?v= force le
     navigateur à recharger le fichier après chaque recompilation. --}}
<link rel="stylesheet" href="{{ asset('css/app.css') }}?v={{ @filemtime(public_path('css/app.css')) ?: '1' }}">
