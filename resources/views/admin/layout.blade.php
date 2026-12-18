<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>@yield('title', 'Admin Dashboard') - Anggelos Delivery</title>
    <link rel="icon" type="image/png" href="{{ asset('images/logo.png') }}">
    
    <!-- Icônes, carte et styles servis depuis public/ (aucun CDN) -->
    <link rel="stylesheet" href="{{ asset('vendor/fontawesome/css/all.min.css') }}?v=6.5.1">
    <link rel="stylesheet" href="{{ asset('vendor/leaflet/leaflet.css') }}?v=1.9.4">
    <script src="{{ asset('vendor/leaflet/leaflet.js') }}?v=1.9.4"></script>
    @include('partials.app-css')

    <style>
        body {
            font-family: 'Inter', sans-serif;
            background-color: #f8fafc;
            color: #0f172a;
        }
        .white-card {
            background: #ffffff;
            border: 1px solid #e2e8f0;
            box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.05);
        }
    </style>
    @stack('styles')
</head>
<body class="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row font-sans antialiased">

    <!-- Sidebar Navigation -->
    <aside class="w-full md:w-64 bg-white border-r border-slate-200 p-6 flex flex-col justify-between shrink-0 shadow-sm">
        <div>
            <!-- Brand Logo -->
            <div class="flex items-center space-x-3 mb-8">
                <div class="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 p-1 flex items-center justify-center shadow-sm shrink-0">
                    <img src="{{ asset('images/logo.png') }}" alt="Anggelos Logo" class="max-h-full max-w-full object-contain">
                </div>
                <div>
                    <h1 class="font-extrabold text-lg text-blue-700 tracking-wide">ANGGELOS</h1>
                    <p class="text-xs text-emerald-600 font-semibold">we deliver blessings</p>
                </div>
            </div>

            <!-- Navigation Links -->
            <nav class="space-y-1.5">
                <a href="{{ route('admin.dashboard') }}" class="flex items-center space-x-3 px-4 py-3 rounded-xl transition font-medium text-sm {{ request()->routeIs('admin.dashboard') ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold' : 'text-slate-600 hover:text-blue-700 hover:bg-slate-100' }}">
                    <i class="fa-solid fa-chart-pie w-5 text-center text-blue-600"></i>
                    <span>Tableau de bord</span>
                </a>

                <a href="{{ route('admin.couriers') }}" class="flex items-center justify-between px-4 py-3 rounded-xl transition font-medium text-sm {{ request()->routeIs('admin.couriers*') ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold' : 'text-slate-600 hover:text-blue-700 hover:bg-slate-100' }}">
                    <div class="flex items-center space-x-3">
                        <i class="fa-solid fa-id-card w-5 text-center text-emerald-600"></i>
                        <span>Validation Livreurs</span>
                    </div>
                    @php
                        $pendingCount = \App\Models\CourierProfile::where('status', 'pending')->count();
                    @endphp
                    @if($pendingCount > 0)
                        <span class="bg-emerald-500 text-white text-xs font-bold px-2 py-0.5 rounded-full shadow-sm animate-pulse">
                            {{ $pendingCount }}
                        </span>
                    @endif
                </a>

                <a href="{{ route('admin.clients') }}" class="flex items-center justify-between px-4 py-3 rounded-xl transition font-medium text-sm {{ request()->routeIs('admin.clients*') ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold' : 'text-slate-600 hover:text-blue-700 hover:bg-slate-100' }}">
                    <div class="flex items-center space-x-3">
                        <i class="fa-solid fa-users w-5 text-center text-sky-600"></i>
                        <span>Clients</span>
                    </div>
                    @php
                        $newClientAlerts = Auth::user()->unreadNotifications()->where('data', 'like', '%"kind":"client"%')->count();
                    @endphp
                    <span data-client-badge class="bg-sky-500 text-white text-xs font-bold px-2 py-0.5 rounded-full shadow-sm {{ $newClientAlerts > 0 ? '' : 'hidden' }}" title="Nouveaux clients">{{ $newClientAlerts }}</span>
                </a>

                <a href="{{ route('admin.deliveries') }}" class="flex items-center space-x-3 px-4 py-3 rounded-xl transition font-medium text-sm {{ request()->routeIs('admin.deliveries*') ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold' : 'text-slate-600 hover:text-blue-700 hover:bg-slate-100' }}">
                    <i class="fa-solid fa-boxes-packing w-5 text-center text-blue-600"></i>
                    <span>Toutes les Livraisons</span>
                </a>

                <a href="{{ route('admin.finance') }}" class="flex items-center justify-between px-4 py-3 rounded-xl transition font-medium text-sm {{ request()->routeIs('admin.finance*') ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold' : 'text-slate-600 hover:text-blue-700 hover:bg-slate-100' }}">
                    <div class="flex items-center space-x-3">
                        <i class="fa-solid fa-wallet w-5 text-center text-emerald-600"></i>
                        <span>Finances & Virements</span>
                    </div>
                    @php
                        $pendingPayoutsCount = \App\Models\PayoutRequest::where('status', 'pending')->count();
                    @endphp
                    @if($pendingPayoutsCount > 0)
                        <span class="bg-amber-500 text-white text-xs font-bold px-2 py-0.5 rounded-full shadow-sm animate-bounce">
                            {{ $pendingPayoutsCount }}
                        </span>
                    @endif
                </a>

                <a href="{{ route('admin.agencies') }}" class="flex items-center space-x-3 px-4 py-3 rounded-xl transition font-medium text-sm {{ request()->routeIs('admin.agencies*') ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold' : 'text-slate-600 hover:text-blue-700 hover:bg-slate-100' }}">
                    <i class="fa-solid fa-building-user w-5 text-center text-purple-600"></i>
                    <span>Agences Partenaires</span>
                </a>

                <a href="{{ route('admin.disputes') }}" class="flex items-center justify-between px-4 py-3 rounded-xl transition font-medium text-sm {{ request()->routeIs('admin.disputes*') ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold' : 'text-slate-600 hover:text-blue-700 hover:bg-slate-100' }}">
                    <div class="flex items-center space-x-3">
                        <i class="fa-solid fa-triangle-exclamation w-5 text-center text-rose-600"></i>
                        <span>Litiges & Conflits</span>
                    </div>
                    @php
                        $openDisputes = \App\Models\Dispute::where('status', 'open')->count();
                    @endphp
                    @if($openDisputes > 0)
                        <span class="bg-rose-500 text-white text-xs font-bold px-2 py-0.5 rounded-full shadow-sm">
                            {{ $openDisputes }}
                        </span>
                    @endif
                </a>

                <a href="{{ route('admin.merchants') }}" class="flex items-center space-x-3 px-4 py-3 rounded-xl transition font-medium text-sm {{ request()->routeIs('admin.merchants*') ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold' : 'text-slate-600 hover:text-blue-700 hover:bg-slate-100' }}">
                    <i class="fa-solid fa-code w-5 text-center text-indigo-600"></i>
                    <span>Marchands & Clés API</span>
                </a>

                <a href="{{ route('admin.pricing') }}" class="flex items-center space-x-3 px-4 py-3 rounded-xl transition font-medium text-sm {{ request()->routeIs('admin.pricing*') ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold' : 'text-slate-600 hover:text-blue-700 hover:bg-slate-100' }}">
                    <i class="fa-solid fa-sliders w-5 text-center text-amber-600"></i>
                    <span>Grille Tarifaire</span>
                </a>

                <a href="{{ route('admin.reports') }}" class="flex items-center space-x-3 px-4 py-3 rounded-xl transition font-medium text-sm {{ request()->routeIs('admin.reports*') ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold' : 'text-slate-600 hover:text-blue-700 hover:bg-slate-100' }}">
                    <i class="fa-solid fa-file-csv w-5 text-center text-emerald-600"></i>
                    <span>Rapports & Exports</span>
                </a>
            </nav>
        </div>

        <!-- Admin Profile / Logout -->
        <div class="pt-6 border-t border-slate-200">
            <div class="flex items-center justify-between">
                <div class="flex items-center space-x-3">
                    <div class="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-sm">
                        {{ strtoupper(substr(Auth::user()->name ?? 'A', 0, 1)) }}
                    </div>
                    <div>
                        <p class="text-sm font-bold text-slate-800 leading-tight">{{ Auth::user()->name ?? 'Admin' }}</p>
                        <p class="text-xs text-emerald-600 font-medium">Super Admin</p>
                    </div>
                </div>
                <form action="{{ route('admin.logout') }}" method="POST">
                    @csrf
                    <button type="submit" class="text-slate-400 hover:text-rose-600 transition p-2 text-sm" title="Déconnexion">
                        <i class="fa-solid fa-power-off"></i>
                    </button>
                </form>
            </div>
        </div>
    </aside>

    <!-- Main Content Area -->
    <main class="flex-1 p-6 md:p-10 overflow-y-auto max-w-7xl mx-auto w-full">
        @php
            $alertsUnread = Auth::user()->unreadNotifications()->count();
            $alertsLatest = Auth::user()->notifications()->take(8)->get()
                ->map(fn ($n) => \App\Http\Controllers\Admin\NotificationController::present($n));
        @endphp

        <!-- Alertes : cloche, bandeaux et notifications du navigateur -->
        <div class="flex items-center justify-end gap-3 mb-6">
            <button type="button" id="alertsEnable" class="hidden items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-600 hover:text-blue-700 hover:border-blue-200 transition shadow-sm">
                <i class="fa-solid fa-desktop text-blue-600"></i>
                <span>Activer les alertes sur cet ordinateur</span>
            </button>
            <div class="relative" id="bellWrap">
                <button type="button" id="bellBtn" class="relative w-11 h-11 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-blue-700 hover:border-blue-200 transition shadow-sm flex items-center justify-center" aria-label="Alertes">
                    <i class="fa-solid fa-bell"></i>
                    <span id="bellCount" class="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center justify-center {{ $alertsUnread > 0 ? '' : 'hidden' }}">{{ $alertsUnread }}</span>
                </button>
                <div id="bellMenu" class="hidden absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 shadow-xl z-[1000]">
                    <div class="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                        <p class="text-sm font-extrabold text-slate-900">Alertes</p>
                        <form action="{{ route('admin.notifications.read_all') }}" method="POST">
                            @csrf
                            <button type="submit" class="text-xs font-bold text-blue-600 hover:underline">Tout marquer comme lu</button>
                        </form>
                    </div>
                    <div id="bellList" class="max-h-96 overflow-y-auto divide-y divide-slate-100">
                        @forelse($alertsLatest as $alert)
                            <a href="{{ $alert['url'] }}" class="flex items-start gap-3 px-4 py-3 hover:bg-slate-50 {{ $alert['read'] ? '' : 'bg-blue-50/60' }}">
                                <i class="fa-solid {{ $alert['icon'] }} mt-0.5 w-5 text-center {{ $alert['kind'] === 'client' ? 'text-sky-600' : 'text-amber-600' }}"></i>
                                <span class="flex-1 min-w-0">
                                    <span class="block text-sm font-bold text-slate-900">{{ $alert['title'] }}</span>
                                    <span class="block text-xs text-slate-600 truncate">{{ $alert['message'] }}</span>
                                    <span class="block text-[11px] text-slate-400 mt-0.5">{{ $alert['ago'] }}</span>
                                </span>
                                @unless($alert['read'])<span class="w-2 h-2 rounded-full bg-blue-600 mt-1.5"></span>@endunless
                            </a>
                        @empty
                            <p class="px-4 py-8 text-center text-sm text-slate-500">Aucune alerte pour le moment.</p>
                        @endforelse
                    </div>
                    <a href="{{ route('admin.notifications') }}" class="block px-4 py-3 text-center text-xs font-bold text-blue-600 border-t border-slate-100 hover:bg-slate-50">Voir toutes les alertes</a>
                </div>
            </div>
        </div>
        <div id="toastZone" class="fixed top-4 right-4 z-[2000] space-y-3 w-80 max-w-[calc(100vw-2rem)]"></div>

        <!-- Toast Flash Messages -->
        @if(session('success'))
            <div class="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-between shadow-sm">
                <div class="flex items-center space-x-3">
                    <i class="fa-solid fa-circle-check text-emerald-600 text-lg"></i>
                    <span class="font-medium">{{ session('success') }}</span>
                </div>
            </div>
        @endif

        @if(session('warning'))
            <div class="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-between shadow-sm">
                <div class="flex items-center space-x-3">
                    <i class="fa-solid fa-triangle-exclamation text-amber-600 text-lg"></i>
                    <span class="font-medium">{{ session('warning') }}</span>
                </div>
            </div>
        @endif

        @yield('content')
    </main>

    <script>
    // Alertes de l'administration : actualisation toutes les 30 s, bandeau à l'écran,
    // notification du navigateur (si autorisée) et compteur dans le titre de l'onglet.
    (function () {
        var feedUrl = @json(route('admin.notifications.feed'));
        var logo = @json(asset('images/logo.png'));
        var seen = new Set(@json($alertsLatest->pluck('id')));
        var baseTitle = document.title.replace(/^\(\d+\) /, '');
        var unreadNow = {{ $alertsUnread }};

        var bellBtn = document.getElementById('bellBtn');
        var bellMenu = document.getElementById('bellMenu');
        var bellCount = document.getElementById('bellCount');
        var bellList = document.getElementById('bellList');
        var toastZone = document.getElementById('toastZone');
        var enableBtn = document.getElementById('alertsEnable');

        bellBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            bellMenu.classList.toggle('hidden');
        });
        document.addEventListener('click', function (e) {
            if (!document.getElementById('bellWrap').contains(e.target)) bellMenu.classList.add('hidden');
        });

        function setTitle(count) {
            document.title = (count > 0 ? '(' + count + ') ' : '') + baseTitle;
        }
        setTitle(unreadNow);

        function el(tag, cls, text) {
            var node = document.createElement(tag);
            if (cls) node.className = cls;
            if (text !== undefined) node.textContent = text;
            return node;
        }

        function item(alert) {
            var link = el('a', 'flex items-start gap-3 px-4 py-3 hover:bg-slate-50' + (alert.read ? '' : ' bg-blue-50/60'));
            link.href = alert.url;
            link.appendChild(el('i', 'fa-solid ' + alert.icon + ' mt-0.5 w-5 text-center ' + (alert.kind === 'client' ? 'text-sky-600' : 'text-amber-600')));
            var body = el('span', 'flex-1 min-w-0');
            body.appendChild(el('span', 'block text-sm font-bold text-slate-900', alert.title));
            body.appendChild(el('span', 'block text-xs text-slate-600 truncate', alert.message));
            body.appendChild(el('span', 'block text-[11px] text-slate-400 mt-0.5', alert.ago || ''));
            link.appendChild(body);
            if (!alert.read) link.appendChild(el('span', 'w-2 h-2 rounded-full bg-blue-600 mt-1.5'));
            return link;
        }

        function render(items) {
            bellList.innerHTML = '';
            if (!items.length) {
                bellList.appendChild(el('p', 'px-4 py-8 text-center text-sm text-slate-500', 'Aucune alerte pour le moment.'));
                return;
            }
            items.forEach(function (alert) { bellList.appendChild(item(alert)); });
        }

        function chime() {
            try {
                var Ctx = window.AudioContext || window.webkitAudioContext;
                var ctx = new Ctx();
                [660, 880].forEach(function (freq, i) {
                    var osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + i * 0.18;
                    osc.frequency.value = freq;
                    gain.gain.setValueAtTime(0.0001, t);
                    gain.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
                    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
                    osc.connect(gain).connect(ctx.destination);
                    osc.start(t);
                    osc.stop(t + 0.32);
                });
            } catch (e) { /* son bloqué par le navigateur : le bandeau suffit */ }
        }

        function toast(alert) {
            var box = el('div', 'bg-white border border-slate-200 border-l-4 ' + (alert.kind === 'client' ? 'border-l-sky-500' : 'border-l-amber-500') + ' shadow-xl p-4 flex items-start gap-3');
            box.appendChild(el('i', 'fa-solid ' + alert.icon + ' mt-0.5 ' + (alert.kind === 'client' ? 'text-sky-600' : 'text-amber-600')));
            var body = el('div', 'flex-1 min-w-0');
            body.appendChild(el('p', 'text-sm font-extrabold text-slate-900', alert.title));
            body.appendChild(el('p', 'text-xs text-slate-600 truncate', alert.message));
            var open = el('a', 'inline-block mt-1.5 text-xs font-bold text-blue-600 hover:underline', 'Voir');
            open.href = alert.url;
            body.appendChild(open);
            box.appendChild(body);
            var close = el('button', 'text-slate-400 hover:text-slate-600');
            close.type = 'button';
            close.setAttribute('aria-label', 'Fermer');
            close.appendChild(el('i', 'fa-solid fa-xmark'));
            close.addEventListener('click', function () { box.remove(); });
            box.appendChild(close);
            toastZone.appendChild(box);
            setTimeout(function () { box.remove(); }, 12000);
        }

        function desktop(alert) {
            if (!('Notification' in window) || Notification.permission !== 'granted') return;
            try {
                var n = new Notification(alert.title, { body: alert.message, icon: logo, tag: alert.id });
                n.onclick = function () { window.focus(); window.location.href = alert.url; };
            } catch (e) { /* notifications indisponibles */ }
        }

        if ('Notification' in window && Notification.permission === 'default') {
            enableBtn.classList.remove('hidden');
            enableBtn.classList.add('inline-flex');
            enableBtn.addEventListener('click', function () {
                Notification.requestPermission().then(function () {
                    enableBtn.classList.add('hidden');
                    enableBtn.classList.remove('inline-flex');
                });
            });
        }

        function poll() {
            fetch(feedUrl, { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (data) {
                    if (!data) return;
                    bellCount.textContent = data.unread;
                    bellCount.classList.toggle('hidden', data.unread < 1);
                    setTitle(data.unread);
                    var clientBadge = document.querySelector('[data-client-badge]');
                    if (clientBadge) {
                        clientBadge.textContent = data.unread_clients;
                        clientBadge.classList.toggle('hidden', data.unread_clients < 1);
                    }
                    render(data.items);
                    var fresh = data.items.filter(function (a) { return !seen.has(a.id) && !a.read; });
                    data.items.forEach(function (a) { seen.add(a.id); });
                    fresh.reverse().forEach(function (a) { toast(a); desktop(a); });
                    if (fresh.length) chime();
                })
                .catch(function () { /* hors connexion : nouvel essai dans 30 s */ });
        }
        setInterval(poll, 30000);
    })();
    </script>

    @stack('scripts')
</body>
</html>>
