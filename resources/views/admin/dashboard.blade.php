@extends('admin.layout')

@section('title', 'Tableau de bord')

@section('content')
<div class="space-y-8">
    
    <!-- Header Page Title -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
            <h1 class="text-2xl font-extrabold text-blue-900">Tableau de Bord Général</h1>
            <p class="text-slate-500 text-sm font-medium">Aperçu en temps réel de la flotte, des livraisons et des validations KYC.</p>
        </div>
        <div>
            <a href="{{ route('admin.couriers') }}" class="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-bold text-sm hover:bg-amber-100 transition shadow-sm">
                <i class="fa-solid fa-id-card text-amber-600"></i>
                <span>Livreurs En Attente ({{ $stats['pending_couriers'] }})</span>
            </a>
        </div>
    </div>

    <!-- Stats Grid -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5">

        <!-- Clients inscrits -->
        <a href="{{ route('admin.clients') }}" class="bg-white p-5 border border-slate-200 shadow-sm hover:border-sky-300 transition block">
            <div class="flex items-center justify-between">
                <span class="text-slate-500 text-xs font-bold uppercase tracking-wider">Clients Inscrits</span>
                <div class="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center">
                    <i class="fa-solid fa-users text-lg font-bold"></i>
                </div>
            </div>
            <div class="mt-4 flex items-baseline justify-between">
                <span class="text-3xl font-black text-slate-900">{{ $stats['total_clients'] }}</span>
                <span class="text-xs text-sky-600 font-semibold">+{{ $stats['new_clients_week'] }} en 7 jours</span>
            </div>
        </a>
        
        <!-- Total Livraisons -->
        <div class="bg-white p-5 border border-slate-200 shadow-sm">
            <div class="flex items-center justify-between">
                <span class="text-slate-500 text-xs font-bold uppercase tracking-wider">Total Livraisons</span>
                <div class="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center">
                    <i class="fa-solid fa-box text-lg font-bold"></i>
                </div>
            </div>
            <div class="mt-4 flex items-baseline justify-between">
                <span class="text-3xl font-black text-slate-900">{{ $stats['total_deliveries'] }}</span>
                <span class="text-xs text-blue-600 font-semibold">Courses passées & actives</span>
            </div>
        </div>

        <!-- Livraisons En Cours -->
        <div class="bg-white p-5 border border-slate-200 shadow-sm">
            <div class="flex items-center justify-between">
                <span class="text-slate-500 text-xs font-bold uppercase tracking-wider">Livraisons Actives</span>
                <div class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center">
                    <i class="fa-solid fa-truck-fast text-lg font-bold"></i>
                </div>
            </div>
            <div class="mt-4 flex items-baseline justify-between">
                <span class="text-3xl font-black text-slate-900">{{ $stats['active_deliveries'] }}</span>
                <span class="text-xs text-emerald-600 font-semibold">En transit / acceptées</span>
            </div>
        </div>

        <!-- Livreurs Valides & En Ligne -->
        <div class="bg-white p-5 border border-slate-200 shadow-sm">
            <div class="flex items-center justify-between">
                <span class="text-slate-500 text-xs font-bold uppercase tracking-wider">Livreurs En Ligne</span>
                <div class="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center">
                    <i class="fa-solid fa-motorcycle text-lg font-bold"></i>
                </div>
            </div>
            <div class="mt-4 flex items-baseline justify-between">
                <span class="text-3xl font-black text-slate-900">{{ $stats['online_couriers'] }}</span>
                <span class="text-xs text-slate-500 font-medium">Sur {{ $stats['approved_couriers'] }} approuvés</span>
            </div>
        </div>

        <!-- Chiffre d'Affaires -->
        <div class="bg-white p-5 border border-slate-200 shadow-sm">
            <div class="flex items-center justify-between">
                <span class="text-slate-500 text-xs font-bold uppercase tracking-wider">Revenu Total (Frais)</span>
                <div class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center">
                    <i class="fa-solid fa-wallet text-lg font-bold"></i>
                </div>
            </div>
            <div class="mt-4 flex items-baseline justify-between">
                <span class="text-2xl font-black text-emerald-600">{{ number_format($stats['total_revenue'], 0, ',', ' ') }} <span class="text-xs font-bold text-slate-400">FCFA</span></span>
            </div>
        </div>
    </div>

    <!-- Interactive Leaflet Map Section -->
    <div class="bg-white p-6 border border-slate-200 shadow-sm space-y-4">
        <div class="flex items-center justify-between">
            <h2 class="text-lg font-bold text-slate-900 flex items-center space-x-2">
                <i class="fa-solid fa-map-location-dot text-blue-600"></i>
                <span>Carte d'Activité en Direct (OpenStreetMap / Leaflet)</span>
            </h2>
            <span class="text-xs text-slate-500 flex items-center space-x-2 font-medium">
                <span class="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping"></span>
                <span>Positions GPS des Livreurs</span>
            </span>
        </div>
        
        <div id="liveMap" class="w-full h-[400px] border border-slate-200 z-10 shadow-inner"></div>
    </div>

    <!-- Livreurs à valider, nouveaux clients, livraisons récentes -->
    <div class="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-8">

        <!-- Derniers clients inscrits -->
        <div class="bg-white p-6 border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between">
                <h2 class="text-lg font-bold text-slate-900 flex items-center space-x-2">
                    <i class="fa-solid fa-user-plus text-sky-600"></i>
                    <span>Derniers Clients Inscrits</span>
                </h2>
                <a href="{{ route('admin.clients') }}" class="text-xs font-bold text-blue-600 hover:underline">Voir tout</a>
            </div>

            @if($recentClients->isEmpty())
                <div class="p-8 text-center text-slate-500 bg-slate-50 border border-slate-200">
                    <p class="text-sm font-medium">Aucun client inscrit pour le moment.</p>
                </div>
            @else
                <div class="divide-y divide-slate-100">
                    @foreach($recentClients as $client)
                        <a href="{{ route('admin.clients.show', $client->id) }}" class="py-3 flex items-center justify-between hover:bg-slate-50 -mx-2 px-2">
                            <div class="flex items-center space-x-3 min-w-0">
                                <div class="w-10 h-10 rounded-full bg-sky-50 text-sky-700 font-bold border border-sky-100 flex items-center justify-center shrink-0">
                                    {{ mb_strtoupper(mb_substr($client->name, 0, 1)) }}
                                </div>
                                <div class="min-w-0">
                                    <p class="text-sm font-bold text-slate-900 truncate">{{ $client->name }}</p>
                                    <p class="text-xs text-slate-500 font-medium">{{ $client->phone }} &bull; {{ $client->deliveries_count }} course(s)</p>
                                </div>
                            </div>
                            <span class="text-xs text-slate-500 shrink-0 ml-2">{{ $client->created_at?->locale('fr')->diffForHumans() }}</span>
                        </a>
                    @endforeach
                </div>
            @endif
        </div>
        
        <!-- Pending KYC Approval Section -->
        <div class="bg-white p-6 border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between">
                <h2 class="text-lg font-bold text-slate-900 flex items-center space-x-2">
                    <i class="fa-solid fa-id-card text-amber-500"></i>
                    <span>Dossiers KYC en Attente de Validation</span>
                </h2>
                <a href="{{ route('admin.couriers', ['status' => 'pending']) }}" class="text-xs font-bold text-blue-600 hover:underline">Voir tout</a>
            </div>

            @if($pendingCouriers->isEmpty())
                <div class="p-8 text-center text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                    <i class="fa-solid fa-circle-check text-emerald-500 text-3xl mb-2"></i>
                    <p class="text-sm font-medium">Tous les dossiers livreurs ont été traités !</p>
                </div>
            @else
                <div class="divide-y divide-slate-100">
                    @foreach($pendingCouriers as $courier)
                        <div class="py-3 flex items-center justify-between">
                            <div class="flex items-center space-x-3">
                                <div class="w-10 h-10 rounded-full bg-blue-50 text-blue-700 font-bold border border-blue-100 flex items-center justify-center">
                                    {{ strtoupper(substr($courier->user->name, 0, 1)) }}
                                </div>
                                <div>
                                    <p class="text-sm font-bold text-slate-900">{{ $courier->user->name }}</p>
                                    <p class="text-xs text-slate-500 font-medium">{{ \App\Support\Vehicles::label($courier->vehicle_type) }} &bull; CNI: {{ $courier->id_card_type }}</p>
                                </div>
                            </div>
                            <a href="{{ route('admin.couriers.show', $courier->id) }}" class="px-3 py-1.5 rounded-lg bg-amber-500 text-white font-bold text-xs hover:bg-amber-600 transition shadow-sm">
                                Vérifier Pièces
                            </a>
                        </div>
                    @endforeach
                </div>
            @endif
        </div>

        <!-- Recent Deliveries Section -->
        <div class="bg-white p-6 border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between">
                <h2 class="text-lg font-bold text-slate-900 flex items-center space-x-2">
                    <i class="fa-solid fa-clock-rotate-left text-blue-600"></i>
                    <span>Livraisons Récentes</span>
                </h2>
                <a href="{{ route('admin.deliveries') }}" class="text-xs font-bold text-blue-600 hover:underline">Voir tout</a>
            </div>

            @if($recentDeliveries->isEmpty())
                <div class="p-8 text-center text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                    <p class="text-sm font-medium">Aucune livraison enregistrée pour le moment.</p>
                </div>
            @else
                <div class="divide-y divide-slate-100">
                    @foreach($recentDeliveries as $delivery)
                        <div class="py-3 flex items-center justify-between">
                            <div>
                                <span class="font-mono text-xs font-bold text-blue-600">{{ $delivery->tracking_code }}</span>
                                <p class="text-xs text-slate-600 font-medium truncate max-w-xs">{{ $delivery->pickup_address }} &rarr; {{ $delivery->dropoff_address }}</p>
                            </div>
                            <div class="text-right">
                                <span class="text-xs font-bold px-2.5 py-0.5 rounded-full 
                                    @if($delivery->status == 'delivered') bg-emerald-100 text-emerald-700 border border-emerald-200
                                    @elseif($delivery->status == 'pending') bg-amber-100 text-amber-700 border border-amber-200
                                    @else bg-blue-100 text-blue-700 border border-blue-200 @endif">
                                    {{ strtoupper($delivery->status) }}
                                </span>
                                <p class="text-xs text-slate-700 font-bold mt-1">{{ number_format($delivery->delivery_fee, 0, ',', ' ') }} FCFA</p>
                            </div>
                        </div>
                    @endforeach
                </div>
            @endif
        </div>

    </div>

</div>
@endsection

@push('scripts')
<script>
    document.addEventListener("DOMContentLoaded", function() {
        // Center on Abidjan/Lomé default coordinates
        var map = L.map('liveMap').setView([6.1375, 1.2125], 12);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; OpenStreetMap contributors'
        }).addTo(map);

        // Render Online Couriers on Map
        @foreach($onlineCouriersLocations as $courier)
            L.marker([{{ $courier->current_latitude }}, {{ $courier->current_longitude }}])
                .addTo(map)
                .bindPopup("<b>🛵 {{ $courier->user->name }}</b><br>Tél: {{ $courier->user->phone }}<br>Statut: En Ligne");
        @endforeach

        // Render Recent Deliveries pickup points
        @foreach($recentDeliveries as $delivery)
            L.circleMarker([{{ $delivery->pickup_latitude }}, {{ $delivery->pickup_longitude }}], {
                color: '#10b981',
                radius: 7
            }).addTo(map).bindPopup("<b>📦 Code: {{ $delivery->tracking_code }}</b><br>Départ: {{ $delivery->pickup_address }}");
        @endforeach
    });
</script>
@endpush
