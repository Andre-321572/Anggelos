<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>@yield('title', 'Admin Dashboard') - Anggelos Delivery</title>
    <link rel="icon" type="image/png" href="{{ asset('images/logo.png') }}">
    
    <!-- Google Fonts Inter -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
    
    <!-- Tailwind CSS CDN -->
    <script src="https://cdn.tailwindcss.com"></script>
    <script>
        tailwind.config = {
            theme: {
                extend: {
                    colors: {
                        anggelos: {
                            blue: '#0052cc',
                            sky: '#00a3ff',
                            green: '#10b981',
                            darkBlue: '#003399',
                            bg: '#f8fafc',
                        }
                    },
                    fontFamily: {
                        sans: ['Inter', 'sans-serif'],
                    }
                }
            }
        }
    </script>
    
    <!-- FontAwesome CDN -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
    
    <!-- Leaflet CSS & JS for OpenStreetMap -->
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>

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
        .leaflet-container {
            border-radius: 0.75rem;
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

    @stack('scripts')
</body>
</html>>
