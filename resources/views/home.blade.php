<!DOCTYPE html>
<html lang="fr" class="scroll-smooth">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Anggelos — Livraison express à Lomé</title>
    <meta name="description" content="Envoyez vos colis partout à Lomé : choisissez moto, voiture ou van, indiquez le départ et l'arrivée, un livreur vérifié proche de vous s'en charge. Paiement en espèces, Mixx by Yas ou Moov Money.">
    <link rel="icon" type="image/png" href="{{ asset('images/logo.png') }}">

    {{-- Active les animations d'apparition (sans JavaScript, tout reste visible) --}}
    <script>document.documentElement.classList.add('js');</script>

    <link rel="stylesheet" href="{{ asset('vendor/fontawesome/css/all.min.css') }}?v=6.5.1">
    @include('partials.app-css')
</head>
<body class="font-sans bg-white text-slate-700 antialiased">

    {{-- ============ EN-TÊTE ============ --}}
    <header id="site-header" class="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-slate-100 transition-shadow duration-300">
        <div class="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
            <a href="{{ route('home') }}" class="flex items-center gap-2.5">
                <img src="{{ asset('images/logo.png') }}" alt="Anggelos" class="h-10 w-10 object-contain">
                <span class="text-xl font-extrabold tracking-tight text-anggelos-darkBlue">Anggelos</span>
            </a>
            <nav class="hidden md:flex items-center gap-8 text-sm font-semibold text-slate-600">
                <a href="#comment-ca-marche" class="hover:text-anggelos-blue transition">Comment ça marche</a>
                <a href="#paiement" class="hover:text-anggelos-blue transition">Paiement</a>
                <a href="#devenir-livreur" class="hover:text-anggelos-blue transition">Devenir livreur</a>
            </nav>
        </div>
    </header>

    {{-- ============ HÉRO ============ --}}
    <section class="relative overflow-hidden bg-gradient-to-b from-sky-50 via-white to-white">
        <div class="max-w-6xl mx-auto px-5 pt-14 pb-20 md:pt-20 md:pb-28 grid md:grid-cols-2 gap-14 items-center">
            <div>
                <span class="reveal inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-anggelos-blue bg-white border border-sky-200 px-3 py-1.5 rounded-full">
                    <i class="fa-solid fa-location-dot"></i> Livraison express à Lomé
                </span>
                <h1 class="reveal mt-5 text-4xl md:text-5xl font-black leading-tight text-anggelos-ink" style="--reveal-delay: 100ms">
                    Un colis à envoyer&nbsp;?<br>
                    <span class="text-anggelos-blue">Un livreur proche arrive.</span>
                </h1>
                <p class="reveal mt-5 text-lg text-slate-600 leading-relaxed max-w-lg" style="--reveal-delay: 200ms">
                    Choisissez moto, voiture ou van, indiquez où récupérer et où livrer votre colis.
                    Un livreur vérifié près de vous accepte la course et le remet en main propre.
                </p>
                <div class="reveal mt-8 flex flex-wrap items-center gap-4" style="--reveal-delay: 300ms">
                    <a href="#telecharger" class="inline-flex items-center gap-2.5 bg-anggelos-ink hover:bg-black text-white font-bold px-6 py-3.5 rounded-2xl shadow-lg shadow-slate-900/10 hover:-translate-y-0.5 transition">
                        <i class="fa-brands fa-android text-xl text-emerald-400"></i>
                        <span>Télécharger l'application</span>
                    </a>
                    <a href="#devenir-livreur" class="inline-flex items-center gap-2 font-bold text-anggelos-blue hover:text-anggelos-darkBlue px-2 py-3.5 transition">
                        Devenir livreur <i class="fa-solid fa-arrow-right text-sm"></i>
                    </a>
                </div>
                <ul class="reveal mt-10 flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-slate-600" style="--reveal-delay: 400ms">
                    <li class="flex items-center gap-2"><i class="fa-solid fa-circle-check text-emerald-500"></i> Livreurs vérifiés</li>
                    <li class="flex items-center gap-2"><i class="fa-solid fa-circle-check text-emerald-500"></i> Suivi en direct</li>
                    <li class="flex items-center gap-2"><i class="fa-solid fa-circle-check text-emerald-500"></i> Code secret à la remise</li>
                </ul>
            </div>

            {{-- Aperçu de l'application --}}
            <div class="reveal reveal-zoom relative flex justify-center" style="--reveal-delay: 250ms" aria-hidden="true">
                <div class="absolute -top-8 -right-6 h-64 w-64 rounded-full bg-anggelos-sky/20 blur-3xl"></div>
                <div class="relative w-[300px] animate-float">
                    <div class="rounded-[2.5rem] bg-anggelos-ink p-3 shadow-2xl shadow-blue-900/30">
                        <div class="rounded-[2rem] bg-slate-50 overflow-hidden">
                            <div class="bg-anggelos-blue px-5 pt-6 pb-5 text-white">
                                <p class="text-xs font-semibold opacity-80">Nouvelle course</p>
                                <p class="text-lg font-extrabold">Où va votre colis ?</p>
                            </div>
                            <div class="p-4 space-y-3">
                                <div class="grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
                                    <div class="rounded-xl border-2 border-anggelos-blue bg-blue-50 text-anggelos-blue py-2.5"><i class="fa-solid fa-motorcycle block text-lg mb-0.5"></i>Moto</div>
                                    <div class="rounded-xl border border-slate-200 bg-white text-slate-500 py-2.5"><i class="fa-solid fa-car block text-lg mb-0.5"></i>Voiture</div>
                                    <div class="rounded-xl border border-slate-200 bg-white text-slate-500 py-2.5"><i class="fa-solid fa-van-shuttle block text-lg mb-0.5"></i>Van</div>
                                </div>
                                <div class="rounded-xl bg-white border border-slate-200 p-3 space-y-2.5 text-xs">
                                    <p class="flex items-center gap-2 font-semibold text-slate-800"><span class="h-2.5 w-2.5 rounded-full bg-emerald-500"></span> Grand Marché de Lomé</p>
                                    <div class="ml-1 h-3 border-l-2 border-dashed border-slate-300"></div>
                                    <p class="flex items-center gap-2 font-semibold text-slate-800"><span class="h-2.5 w-2.5 rounded-full bg-rose-500"></span> Tokoin, Lomé</p>
                                </div>
                                <div class="rounded-xl bg-white border border-slate-200 p-3 text-xs">
                                    <p class="text-slate-500 font-semibold">Destinataire</p>
                                    <p class="font-bold text-slate-800">Ama · 90 00 00 00</p>
                                </div>
                                <div class="flex items-center justify-between rounded-xl bg-white border border-slate-200 p-3 text-xs">
                                    <span class="font-semibold text-slate-500">Paiement</span>
                                    <span class="font-bold text-slate-800">Mixx by Yas</span>
                                </div>
                                <div class="rounded-xl bg-anggelos-blue text-white text-center font-extrabold text-sm py-3">
                                    Lancer la course · 2 000 FCFA
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </section>

    {{-- ============ COMMENT ÇA MARCHE ============ --}}
    <section id="comment-ca-marche" class="py-20 bg-white scroll-mt-16">
        <div class="max-w-6xl mx-auto px-5">
            <div class="reveal max-w-2xl">
                <p class="text-sm font-bold uppercase tracking-wider text-anggelos-blue">Comment ça marche</p>
                <h2 class="mt-2 text-3xl md:text-4xl font-black text-anggelos-ink">Votre course en quatre étapes</h2>
            </div>
            <div class="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
                @foreach ([
                    ['fa-motorcycle', 'Choisissez le véhicule', 'Moto pour les petits colis, voiture ou van pour les plus volumineux.'],
                    ['fa-map-location-dot', 'Départ et arrivée', 'Indiquez sur la carte où récupérer le colis et où le livrer.'],
                    ['fa-phone', 'Le destinataire', 'Saisissez le nom et le numéro de la personne qui reçoit le colis.'],
                    ['fa-person-biking', 'Un livreur proche accepte', 'Il récupère le colis et le remet contre votre code secret à 4 chiffres.'],
                ] as $i => [$icon, $title, $text])
                    <div class="reveal" style="--reveal-delay: {{ $i * 120 }}ms">
                        <div class="group relative h-full rounded-2xl border border-slate-200 bg-slate-50/60 p-6 hover:bg-white hover:border-sky-200 hover:shadow-xl hover:shadow-sky-900/5 hover:-translate-y-1 transition duration-300">
                            <span class="absolute top-5 right-5 text-4xl font-black text-slate-200 group-hover:text-sky-100 transition">{{ $i + 1 }}</span>
                            <div class="h-12 w-12 rounded-xl bg-anggelos-blue/10 text-anggelos-blue flex items-center justify-center text-xl group-hover:bg-anggelos-blue group-hover:text-white transition">
                                <i class="fa-solid {{ $icon }}"></i>
                            </div>
                            <h3 class="mt-5 text-lg font-extrabold text-anggelos-ink">{{ $title }}</h3>
                            <p class="mt-2 text-sm leading-relaxed text-slate-600">{{ $text }}</p>
                        </div>
                    </div>
                @endforeach
            </div>

            {{-- Véhicules --}}
            <div class="mt-16 grid md:grid-cols-3 gap-6">
                @foreach ([
                    ['fa-motorcycle', 'Moto', 'Documents, repas, petits cartons : la solution la plus rapide dans la circulation.'],
                    ['fa-car', 'Voiture', 'Colis fragiles ou de taille moyenne, protégés de la pluie et de la poussière.'],
                    ['fa-van-shuttle', 'Van', 'Gros volumes, cartons multiples et marchandises pour les commerçants.'],
                ] as $i => [$icon, $name, $text])
                    <div class="reveal" style="--reveal-delay: {{ $i * 120 }}ms">
                        <div class="flex h-full gap-4 rounded-2xl border border-slate-200 p-5 hover:border-sky-200 hover:shadow-lg hover:shadow-sky-900/5 transition duration-300">
                            <div class="h-14 w-14 shrink-0 rounded-2xl bg-sky-50 text-anggelos-blue flex items-center justify-center text-2xl">
                                <i class="fa-solid {{ $icon }}"></i>
                            </div>
                            <div>
                                <h3 class="font-extrabold text-anggelos-ink">{{ $name }}</h3>
                                <p class="mt-1 text-sm text-slate-600 leading-relaxed">{{ $text }}</p>
                            </div>
                        </div>
                    </div>
                @endforeach
            </div>
        </div>
    </section>

    {{-- ============ PAIEMENT ============ --}}
    <section id="paiement" class="overflow-hidden py-20 bg-anggelos-ink text-white scroll-mt-16">
        <div class="max-w-6xl mx-auto px-5 grid md:grid-cols-2 gap-12 items-center">
            <div class="reveal reveal-left">
                <p class="text-sm font-bold uppercase tracking-wider text-anggelos-sky">Paiement à la livraison</p>
                <h2 class="mt-2 text-3xl md:text-4xl font-black">Réglez comme vous voulez, à l'arrivée du colis</h2>
                <p class="mt-4 text-slate-300 leading-relaxed">
                    Le prix est affiché avant de lancer la course. Les frais de livraison se règlent
                    à l'arrivée, en espèces ou par Mobile Money, directement depuis le téléphone du payeur.
                </p>
            </div>
            <div class="grid gap-4">
                @foreach ([
                    ['fa-money-bills', 'Espèces', 'Remis directement au livreur.'],
                    ['fa-mobile-screen-button', 'Mixx by Yas', 'Validez le paiement avec votre code secret.'],
                    ['fa-mobile-screen-button', 'Moov Money (Flooz)', 'Validez le paiement avec votre code secret.'],
                ] as $i => [$icon, $name, $text])
                    <div class="reveal reveal-right flex items-center gap-4 rounded-2xl bg-white/5 border border-white/10 p-5" style="--reveal-delay: {{ $i * 120 }}ms">
                        <div class="h-12 w-12 shrink-0 rounded-xl bg-anggelos-sky/15 text-anggelos-sky flex items-center justify-center text-xl">
                            <i class="fa-solid {{ $icon }}"></i>
                        </div>
                        <div>
                            <p class="font-extrabold">{{ $name }}</p>
                            <p class="text-sm text-slate-400">{{ $text }}</p>
                        </div>
                    </div>
                @endforeach
            </div>
        </div>
    </section>

    {{-- ============ DEVENIR LIVREUR ============ --}}
    <section id="devenir-livreur" class="overflow-hidden py-20 bg-sky-50/60 scroll-mt-16">
        <div class="max-w-6xl mx-auto px-5 grid md:grid-cols-2 gap-12">
            <div class="reveal">
                <p class="text-sm font-bold uppercase tracking-wider text-anggelos-blue">Devenir livreur</p>
                <h2 class="mt-2 text-3xl md:text-4xl font-black text-anggelos-ink">Vous avez une moto, une voiture ou un van&nbsp;?</h2>
                <p class="mt-4 text-slate-600 leading-relaxed">
                    Inscrivez-vous comme livreur depuis l'application. Notre équipe vérifie votre dossier
                    avant d'activer votre compte : c'est ce qui permet à nos clients de vous confier leurs colis.
                </p>
                <a href="#telecharger" class="mt-8 inline-flex items-center gap-2 bg-anggelos-blue hover:bg-anggelos-darkBlue text-white font-bold px-6 py-3.5 rounded-2xl hover:-translate-y-0.5 transition">
                    Je m'inscris comme livreur <i class="fa-solid fa-arrow-right text-sm"></i>
                </a>
            </div>
            <ol class="space-y-4">
                @foreach ([
                    ['Créez votre compte', 'Nom, téléphone, email et mot de passe.'],
                    ['Votre pièce d\'identité', 'Type et numéro de la pièce, photos recto et verso.'],
                    ['Votre véhicule', 'Moto, voiture ou van, numéro de plaque, photo du véhicule et photo de la plaque.'],
                    ['Validation par notre équipe', 'Une fois votre dossier approuvé, passez en ligne et recevez les courses proches de vous.'],
                ] as $i => [$title, $text])
                    <li class="reveal reveal-right flex gap-4 rounded-2xl bg-white border border-slate-200 p-5" style="--reveal-delay: {{ $i * 120 }}ms">
                        <span class="h-9 w-9 shrink-0 rounded-full bg-anggelos-blue text-white font-extrabold flex items-center justify-center">{{ $i + 1 }}</span>
                        <div>
                            <p class="font-extrabold text-anggelos-ink">{{ $title }}</p>
                            <p class="mt-0.5 text-sm text-slate-600">{{ $text }}</p>
                        </div>
                    </li>
                @endforeach
            </ol>
        </div>
    </section>

    {{-- ============ PIED DE PAGE & TÉLÉCHARGEMENT ============ --}}
    <footer id="telecharger" class="relative overflow-hidden bg-gradient-to-b from-sky-400 via-sky-500 to-sky-700 text-white scroll-mt-16">
        {{-- Halos clairs, façon nuages --}}
        <div class="pointer-events-none absolute inset-0" aria-hidden="true">
            <div class="absolute -top-24 -left-16 h-72 w-72 rounded-full bg-white/30 blur-3xl"></div>
            <div class="absolute top-1/4 -right-24 h-80 w-80 rounded-full bg-white/20 blur-3xl"></div>
            <div class="absolute -bottom-20 left-1/4 h-48 w-[36rem] rounded-full bg-sky-300/40 blur-3xl"></div>
        </div>

        <div class="relative max-w-6xl mx-auto px-5 pt-20 pb-10">
            <div class="reveal reveal-zoom grid md:grid-cols-2 gap-10 items-center rounded-3xl bg-white p-8 md:p-12 text-slate-700 shadow-2xl shadow-sky-900/25">
                <div>
                    <p class="text-sm font-bold uppercase tracking-wider text-sky-600">Application Android</p>
                    <h2 class="mt-2 text-3xl md:text-4xl font-black text-anggelos-ink">Téléchargez l'application Anggelos</h2>
                    <p class="mt-3 text-slate-600 leading-relaxed">
                        Une seule application pour envoyer vos colis ou devenir livreur.
                        Disponible pour Android.
                    </p>

                    @if (session('apk_unavailable'))
                        <div class="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
                            <i class="fa-solid fa-clock mr-1.5"></i>
                            L'application sera disponible au téléchargement très bientôt.
                        </div>
                    @endif

                    {{-- Badge de téléchargement (style "store") --}}
                    <a href="{{ route('download.apk') }}"
                       class="mt-8 inline-flex items-center gap-3.5 rounded-2xl bg-black hover:bg-anggelos-ink px-5 py-3 shadow-xl shadow-slate-900/20 hover:-translate-y-0.5 transition group">
                        <i class="fa-brands fa-android text-4xl text-emerald-400 group-hover:scale-110 transition"></i>
                        <span class="text-left leading-tight">
                            <span class="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">Télécharger l'APK</span>
                            <span class="block text-xl font-extrabold text-white">Anggelos pour Android</span>
                        </span>
                    </a>
                    <p class="mt-3 text-xs text-slate-500">Version {{ $apkVersion }} · Téléchargement direct, gratuit</p>
                </div>

                <div class="rounded-2xl bg-sky-50 border border-sky-100 p-6">
                    <p class="font-extrabold text-anggelos-ink">Installer l'application</p>
                    <ol class="mt-4 space-y-3.5 text-sm text-slate-600">
                        @foreach ([
                            'Appuyez sur « Télécharger l\'APK » depuis votre téléphone Android.',
                            'Ouvrez le fichier téléchargé. Si votre téléphone le demande, autorisez l\'installation depuis cette source.',
                            'Ouvrez Anggelos et créez votre compte client ou livreur.',
                        ] as $i => $step)
                            <li class="flex gap-3">
                                <span class="h-6 w-6 shrink-0 rounded-full bg-sky-500 text-white text-xs font-black flex items-center justify-center">{{ $i + 1 }}</span>
                                <span class="pt-0.5">{{ $step }}</span>
                            </li>
                        @endforeach
                    </ol>
                </div>
            </div>

            <div class="mt-14 pt-8 border-t border-white/30 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
                <div class="flex items-center gap-2.5">
                    <span class="h-9 w-9 rounded-xl bg-white flex items-center justify-center shadow-sm">
                        <img src="{{ asset('images/logo.png') }}" alt="" class="h-7 w-7 object-contain">
                    </span>
                    <span class="font-extrabold text-white">Anggelos</span>
                    <span class="text-white font-medium">· we deliver blessings</span>
                </div>
                <p class="text-white font-medium">&copy; {{ date('Y') }} Anggelos. Lomé, Togo.</p>
            </div>
        </div>
    </footer>

    {{-- Retour en haut de la page --}}
    <a href="#" id="to-top" aria-label="Revenir en haut de la page"
       class="to-top fixed bottom-5 right-5 z-40 h-12 w-12 rounded-full bg-anggelos-blue hover:bg-anggelos-darkBlue text-white shadow-lg shadow-blue-900/25 flex items-center justify-center">
        <i class="fa-solid fa-arrow-up"></i>
    </a>

    <script>
        (function () {
            // Apparition des blocs quand ils arrivent à l'écran
            var items = document.querySelectorAll('.reveal');
            if ('IntersectionObserver' in window) {
                var observer = new IntersectionObserver(function (entries) {
                    entries.forEach(function (entry) {
                        if (entry.isIntersecting) {
                            entry.target.classList.add('is-visible');
                            observer.unobserve(entry.target);
                        }
                    });
                }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
                items.forEach(function (el) { observer.observe(el); });
            } else {
                items.forEach(function (el) { el.classList.add('is-visible'); });
            }

            // Ombre sous l'en-tête et bouton « retour en haut » selon le défilement
            var header = document.getElementById('site-header');
            var toTop = document.getElementById('to-top');
            var onScroll = function () {
                var y = window.scrollY;
                header.classList.toggle('shadow-md', y > 10);
                toTop.classList.toggle('is-shown', y > 600);
            };
            window.addEventListener('scroll', onScroll, { passive: true });
            onScroll();

            toTop.addEventListener('click', function (e) {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
        })();
    </script>

</body>
</html>
