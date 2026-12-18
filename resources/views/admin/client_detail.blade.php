@extends('admin.layout')

@section('title', 'Client · ' . $client->name)

@php
    $statusStyles = [
        'pending' => ['En attente', 'bg-amber-50 text-amber-800 border-amber-200'],
        'accepted' => ['Acceptée', 'bg-blue-50 text-blue-800 border-blue-200'],
        'picked_up' => ['Colis récupéré', 'bg-sky-50 text-sky-800 border-sky-200'],
        'in_transit' => ['En route', 'bg-sky-50 text-sky-800 border-sky-200'],
        'delivered' => ['Livrée', 'bg-emerald-50 text-emerald-800 border-emerald-200'],
        'cancelled' => ['Annulée', 'bg-rose-50 text-rose-800 border-rose-200'],
    ];
@endphp

@section('content')
<div class="space-y-6">

    <a href="{{ route('admin.clients') }}" class="inline-flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-blue-700">
        <i class="fa-solid fa-arrow-left"></i>
        <span>Tous les clients</span>
    </a>

    <!-- Identité -->
    <div class="bg-white p-6 border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div class="flex items-center gap-4">
            <div class="w-16 h-16 rounded-full bg-sky-50 text-sky-700 text-2xl font-black border border-sky-100 flex items-center justify-center shrink-0">
                {{ mb_strtoupper(mb_substr($client->name, 0, 1)) }}
            </div>
            <div>
                <h1 class="text-2xl font-extrabold text-blue-900">{{ $client->name }}</h1>
                <p class="text-sm text-slate-600 mt-1">
                    <a href="tel:{{ $client->phone }}" class="font-semibold hover:text-blue-700"><i class="fa-solid fa-phone text-blue-500 mr-1"></i>{{ $client->phone }}</a>
                    <span class="mx-2 text-slate-300">|</span>
                    <a href="mailto:{{ $client->email }}" class="hover:text-blue-700"><i class="fa-solid fa-envelope text-blue-500 mr-1"></i>{{ $client->email }}</a>
                </p>
                <p class="text-xs text-slate-500 mt-1">
                    Inscrit le {{ $client->created_at?->format('d/m/Y à H:i') }} ({{ $client->created_at?->locale('fr')->diffForHumans() }})
                </p>
            </div>
        </div>

        <div class="flex flex-col items-start md:items-end gap-3">
            @if($client->is_active)
                <span class="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                    <i class="fa-solid fa-circle-check text-emerald-600"></i> Compte actif
                </span>
            @else
                <span class="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                    <i class="fa-solid fa-ban text-rose-600"></i> Compte suspendu
                </span>
            @endif
            <form action="{{ route('admin.clients.toggle', $client->id) }}" method="POST"
                onsubmit="return confirm(@js($client->is_active ? 'Suspendre ce compte ? Le client sera déconnecté de l\'application et ne pourra plus se connecter.' : 'Réactiver ce compte ?'))">
                @csrf
                @if($client->is_active)
                    <button type="submit" class="inline-flex items-center gap-2 px-4 py-2 border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-50 transition">
                        <i class="fa-solid fa-user-slash"></i> Suspendre le compte
                    </button>
                @else
                    <button type="submit" class="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition">
                        <i class="fa-solid fa-user-check"></i> Réactiver le compte
                    </button>
                @endif
            </form>
        </div>
    </div>

    <!-- Activité -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white p-5 border border-slate-200 shadow-sm">
            <p class="text-slate-500 text-xs font-bold uppercase tracking-wider">Courses commandées</p>
            <p class="mt-2 text-3xl font-black text-slate-900">{{ $client->deliveries_count }}</p>
        </div>
        <div class="bg-white p-5 border border-slate-200 shadow-sm">
            <p class="text-slate-500 text-xs font-bold uppercase tracking-wider">Livrées</p>
            <p class="mt-2 text-3xl font-black text-emerald-600">{{ $client->delivered_count }}</p>
        </div>
        <div class="bg-white p-5 border border-slate-200 shadow-sm">
            <p class="text-slate-500 text-xs font-bold uppercase tracking-wider">En cours</p>
            <p class="mt-2 text-3xl font-black text-sky-600">{{ $client->active_count }}</p>
        </div>
        <div class="bg-white p-5 border border-slate-200 shadow-sm">
            <p class="text-slate-500 text-xs font-bold uppercase tracking-wider">Total dépensé</p>
            <p class="mt-2 text-2xl font-black text-slate-900">{{ number_format((float) $client->spent, 0, ',', ' ') }} <span class="text-xs font-bold text-slate-400">FCFA</span></p>
        </div>
    </div>

    <!-- Historique des courses -->
    <div class="bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 class="text-lg font-bold text-slate-900"><i class="fa-solid fa-clock-rotate-left text-blue-600 mr-2"></i>Courses du client</h2>
            @if($client->last_delivery_at)
                <span class="text-xs text-slate-500">Dernière commande {{ \Illuminate\Support\Carbon::parse($client->last_delivery_at)->locale('fr')->diffForHumans() }}</span>
            @endif
        </div>

        @if($deliveries->isEmpty())
            <div class="p-12 text-center text-slate-500 space-y-3 bg-slate-50">
                <i class="fa-solid fa-box-open text-4xl text-slate-400"></i>
                <p class="text-sm font-medium">Ce client n'a encore commandé aucune course.</p>
            </div>
        @else
            <div class="overflow-x-auto">
                <table class="w-full text-left text-sm text-slate-700">
                    <thead class="bg-slate-50 text-xs uppercase font-bold text-slate-500 border-b border-slate-200">
                        <tr>
                            <th class="px-6 py-3">Course</th>
                            <th class="px-6 py-3">Trajet</th>
                            <th class="px-6 py-3">Livreur</th>
                            <th class="px-6 py-3">Tarif</th>
                            <th class="px-6 py-3 text-right">Statut</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                        @foreach($deliveries as $delivery)
                            @php [$label, $style] = $statusStyles[$delivery->status] ?? [$delivery->status, 'bg-slate-50 text-slate-700 border-slate-200']; @endphp
                            <tr class="hover:bg-blue-50/50 transition">
                                <td class="px-6 py-3">
                                    <a href="{{ route('admin.deliveries.show', $delivery->id) }}" class="font-mono text-xs font-extrabold text-blue-700 hover:underline">{{ $delivery->tracking_code }}</a>
                                    <p class="text-xs text-slate-500">{{ $delivery->created_at?->format('d/m/Y H:i') }}</p>
                                </td>
                                <td class="px-6 py-3 max-w-xs">
                                    <p class="text-xs text-slate-800 font-semibold truncate"><i class="fa-solid fa-location-dot text-emerald-600 mr-1"></i>{{ $delivery->pickup_address }}</p>
                                    <p class="text-xs text-slate-500 truncate"><i class="fa-solid fa-flag-checkered text-rose-600 mr-1"></i>{{ $delivery->dropoff_address }}</p>
                                </td>
                                <td class="px-6 py-3">
                                    @if($delivery->courier)
                                        <p class="font-semibold text-slate-800">{{ $delivery->courier->name }}</p>
                                        <p class="text-xs text-slate-500">{{ $delivery->courier->phone }}</p>
                                    @else
                                        <span class="text-xs text-slate-400">—</span>
                                    @endif
                                </td>
                                <td class="px-6 py-3 font-bold text-slate-900">{{ number_format($delivery->delivery_fee, 0, ',', ' ') }} FCFA</td>
                                <td class="px-6 py-3 text-right">
                                    <span class="inline-block px-2.5 py-1 border text-xs font-bold {{ $style }}">{{ $label }}</span>
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
            <div class="p-4 border-t border-slate-100 bg-slate-50">
                {{ $deliveries->links() }}
            </div>
        @endif
    </div>

</div>
@endsection
