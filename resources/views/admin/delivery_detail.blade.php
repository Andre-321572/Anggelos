@extends('admin.layout')

@section('title', 'Course ' . $delivery->tracking_code)

@php
    $statusStyles = [
        'pending' => ['En attente d\'un livreur', 'bg-amber-50 text-amber-800 border-amber-200'],
        'accepted' => ['Acceptée par le livreur', 'bg-blue-50 text-blue-800 border-blue-200'],
        'picked_up' => ['Colis récupéré', 'bg-sky-50 text-sky-800 border-sky-200'],
        'in_transit' => ['En route vers le destinataire', 'bg-sky-50 text-sky-800 border-sky-200'],
        'delivered' => ['Livrée', 'bg-emerald-50 text-emerald-800 border-emerald-200'],
        'cancelled' => ['Annulée', 'bg-rose-50 text-rose-800 border-rose-200'],
    ];
    [$statusLabel, $statusStyle] = $statusStyles[$delivery->status] ?? [$delivery->status, 'bg-slate-50 text-slate-700 border-slate-200'];
    $seeing = $diagnosis->where('sees', true);
    $alerted = $diagnosis->where('alert', true);
    $withPhoneAlerts = $diagnosis->filter(fn ($row) => !empty($row['profile']->user?->expo_push_token))->count();
    $citywide = \App\Support\Vehicles::isCitywide($delivery->vehicle_type);
@endphp

@section('content')
<div class="space-y-6">

    <a href="{{ route('admin.deliveries') }}" class="inline-flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-blue-700">
        <i class="fa-solid fa-arrow-left"></i>
        <span>Toutes les livraisons</span>
    </a>

    <!-- En-tête de la course -->
    <div class="bg-white p-6 border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
            <p class="font-mono text-sm font-extrabold text-blue-700">{{ $delivery->tracking_code }}</p>
            <h1 class="text-xl font-extrabold text-slate-900 mt-1">
                <i class="fa-solid {{ \App\Support\Vehicles::icon($delivery->vehicle_type) }} text-blue-600 mr-1"></i>
                {{ \App\Support\Vehicles::label($delivery->vehicle_type) }} · {{ number_format($delivery->delivery_fee, 0, ',', ' ') }} FCFA
            </h1>
            <p class="text-xs text-slate-500 mt-1">Commandée le {{ $delivery->created_at?->format('d/m/Y à H:i') }} ({{ $delivery->created_at?->locale('fr')->diffForHumans() }})</p>
        </div>
        <span class="inline-block px-3 py-1.5 border text-sm font-bold {{ $statusStyle }}">{{ $statusLabel }}</span>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div class="bg-white p-5 border border-slate-200 shadow-sm space-y-3">
            <h2 class="text-xs font-bold uppercase tracking-wider text-slate-500">Client</h2>
            @if($delivery->client)
                <a href="{{ route('admin.clients.show', $delivery->client->id) }}" class="block font-bold text-slate-900 hover:text-blue-700">{{ $delivery->client->name }}</a>
                <p class="text-sm text-slate-600">{{ $delivery->client->phone }}</p>
            @else
                <p class="text-sm text-slate-500">Marchand / API</p>
            @endif
        </div>
        <div class="bg-white p-5 border border-slate-200 shadow-sm space-y-3">
            <h2 class="text-xs font-bold uppercase tracking-wider text-slate-500">Trajet</h2>
            <p class="text-sm text-slate-800"><i class="fa-solid fa-location-dot text-emerald-600 mr-1.5"></i>{{ $delivery->pickup_address }}</p>
            <p class="text-sm text-slate-800"><i class="fa-solid fa-flag-checkered text-rose-600 mr-1.5"></i>{{ $delivery->dropoff_address }}</p>
        </div>
        <div class="bg-white p-5 border border-slate-200 shadow-sm space-y-3">
            <h2 class="text-xs font-bold uppercase tracking-wider text-slate-500">Livreur</h2>
            @if($delivery->courier)
                <p class="font-bold text-slate-900">{{ $delivery->courier->name }}</p>
                <p class="text-sm text-slate-600">{{ $delivery->courier->phone }}</p>
            @else
                <p class="text-sm font-semibold text-amber-700">Aucun livreur n'a encore accepté.</p>
            @endif
        </div>
    </div>

    @if($delivery->status === 'pending')
        <!-- Diagnostic : qui voit cette course ? -->
        <div class="bg-white border border-slate-200 shadow-sm overflow-hidden">
            <div class="px-6 py-4 border-b border-slate-100">
                <h2 class="text-lg font-bold text-slate-900"><i class="fa-solid fa-stethoscope text-blue-600 mr-2"></i>Pourquoi un livreur reçoit ou ne reçoit pas cette course</h2>
                <p class="text-sm text-slate-500 mt-1">
                    Un livreur voit la course s'il est validé, <strong>en ligne</strong>, libre, avec le <strong>même véhicule</strong>@if($citywide).@else
                    et une position GPS récente à moins de <strong>{{ number_format($radius, 1, ',', ' ') }} km</strong> du départ.
                    @endif
                </p>
            </div>

            <!-- Résumé -->
            <div class="px-6 py-4 grid grid-cols-1 md:grid-cols-3 gap-4 border-b border-slate-100 bg-slate-50">
                <div>
                    <p class="text-xs font-bold uppercase tracking-wider text-slate-500">Voient la course</p>
                    <p class="text-2xl font-black {{ $seeing->count() ? 'text-emerald-600' : 'text-rose-600' }}">{{ $seeing->count() }} <span class="text-sm font-bold text-slate-400">/ {{ $diagnosis->count() }} livreurs validés</span></p>
                </div>
                <div>
                    <p class="text-xs font-bold uppercase tracking-wider text-slate-500">Reçoivent une sonnerie (application fermée)</p>
                    <p class="text-2xl font-black {{ $alerted->count() ? 'text-emerald-600' : 'text-amber-600' }}">{{ $alerted->count() }}</p>
                </div>
                <div>
                    <p class="text-xs font-bold uppercase tracking-wider text-slate-500">Téléphones avec alertes activées</p>
                    <p class="text-2xl font-black {{ $withPhoneAlerts ? 'text-slate-900' : 'text-amber-600' }}">{{ $withPhoneAlerts }}</p>
                </div>
            </div>

            @if($withPhoneAlerts === 0 && $diagnosis->isNotEmpty())
                <div class="mx-6 mt-4 p-4 bg-amber-50 border border-amber-200 text-amber-900 text-sm flex gap-3">
                    <i class="fa-solid fa-triangle-exclamation text-amber-600 mt-0.5"></i>
                    <p>
                        <strong>Aucun téléphone de livreur ne peut recevoir d'alerte quand l'application est fermée.</strong>
                        L'application installée n'a pas encore les alertes Firebase : un livreur ne voit une nouvelle course
                        que s'il a l'application <strong>ouverte</strong> (elle sonne alors et affiche la course en moins de 10 secondes).
                    </p>
                </div>
            @endif

            @if($diagnosis->isEmpty())
                <div class="p-12 text-center text-slate-500 space-y-3">
                    <i class="fa-solid fa-user-slash text-4xl text-slate-400"></i>
                    <p class="text-sm font-medium">Aucun livreur validé pour le moment.</p>
                </div>
            @else
                <div class="overflow-x-auto mt-4">
                    <table class="w-full text-left text-sm text-slate-700">
                        <thead class="bg-slate-50 text-xs uppercase font-bold text-slate-500 border-y border-slate-200">
                            <tr>
                                <th class="px-6 py-3">Livreur</th>
                                <th class="px-6 py-3">Véhicule</th>
                                <th class="px-6 py-3">Distance du départ</th>
                                <th class="px-6 py-3">Dernière position</th>
                                <th class="px-6 py-3">Voit la course ?</th>
                                <th class="px-6 py-3">Sonnerie</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">
                            @foreach($diagnosis as $row)
                                @php $profile = $row['profile']; @endphp
                                <tr class="{{ $row['sees'] ? 'bg-emerald-50/40' : '' }}">
                                    <td class="px-6 py-3">
                                        <a href="{{ route('admin.couriers.show', $profile->id) }}" class="font-bold text-slate-900 hover:text-blue-700">{{ $profile->user?->name }}</a>
                                        <p class="text-xs text-slate-500">{{ $profile->user?->phone }}</p>
                                        <p class="text-xs mt-0.5 font-semibold {{ $profile->is_online ? 'text-emerald-600' : 'text-slate-400' }}">
                                            <i class="fa-solid fa-circle text-[8px] mr-1"></i>{{ $profile->is_online ? 'En ligne' : 'Hors ligne' }}
                                        </p>
                                    </td>
                                    <td class="px-6 py-3">
                                        <span class="text-xs font-bold {{ $profile->vehicle_type === $delivery->vehicle_type ? 'text-slate-700' : 'text-rose-700' }}">
                                            <i class="fa-solid {{ \App\Support\Vehicles::icon($profile->vehicle_type) }} mr-1"></i>{{ \App\Support\Vehicles::label($profile->vehicle_type) }}
                                        </span>
                                    </td>
                                    <td class="px-6 py-3 font-semibold">
                                        {{ $row['distance_km'] !== null ? number_format($row['distance_km'], 1, ',', ' ') . ' km' : '—' }}
                                    </td>
                                    <td class="px-6 py-3 text-xs text-slate-600">
                                        @if($row['location_minutes'] === null)
                                            Jamais envoyée
                                        @elseif($row['location_minutes'] < 1)
                                            À l'instant
                                        @else
                                            Il y a {{ $profile->last_location_updated_at?->locale('fr')->diffForHumans(null, true) }}
                                        @endif
                                    </td>
                                    <td class="px-6 py-3">
                                        @if($row['sees'])
                                            <span class="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                                                <i class="fa-solid fa-circle-check"></i> Oui
                                            </span>
                                        @else
                                            <ul class="space-y-1">
                                                @foreach($row['reasons'] as $reason)
                                                    <li class="text-xs font-semibold text-rose-700"><i class="fa-solid fa-xmark mr-1"></i>{{ $reason }}</li>
                                                @endforeach
                                            </ul>
                                        @endif
                                    </td>
                                    <td class="px-6 py-3 text-xs font-bold">
                                        @if($row['alert'])
                                            <span class="text-emerald-700"><i class="fa-solid fa-bell mr-1"></i>Oui</span>
                                        @elseif(empty($profile->user?->expo_push_token))
                                            <span class="text-slate-400"><i class="fa-solid fa-bell-slash mr-1"></i>Alertes non activées</span>
                                        @else
                                            <span class="text-slate-400"><i class="fa-solid fa-bell-slash mr-1"></i>Non</span>
                                        @endif
                                    </td>
                                </tr>
                            @endforeach
                        </tbody>
                    </table>
                </div>
            @endif
        </div>
    @endif

    <!-- Historique -->
    @if($delivery->logs->isNotEmpty())
        <div class="bg-white border border-slate-200 shadow-sm p-6">
            <h2 class="text-lg font-bold text-slate-900 mb-4"><i class="fa-solid fa-list-check text-blue-600 mr-2"></i>Historique</h2>
            <ol class="space-y-3 border-l-2 border-slate-200 pl-5">
                @foreach($delivery->logs as $log)
                    <li>
                        <p class="text-sm font-semibold text-slate-900">{{ $log->note ?: ($statusStyles[$log->status][0] ?? $log->status) }}</p>
                        <p class="text-xs text-slate-500">{{ $log->created_at?->format('d/m/Y H:i') }}</p>
                    </li>
                @endforeach
            </ol>
        </div>
    @endif

</div>
@endsection
