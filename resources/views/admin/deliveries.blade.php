@extends('admin.layout')

@section('title', 'Toutes les Livraisons')

@section('content')
<div class="space-y-6">

    <!-- Header & Filter Tabs -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
            <h1 class="text-2xl font-extrabold text-blue-900">Suivi des Livraisons</h1>
            <p class="text-slate-500 text-sm font-medium">Gestion des courses, suivi des trajets et statuts en temps réel.</p>
        </div>

        <!-- Filter Status Tabs -->
        <div class="flex items-center space-x-2 bg-white p-1.5 rounded-xl border border-slate-200 shadow-sm">
            <a href="{{ route('admin.deliveries', ['status' => 'all']) }}" 
                class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition {{ $status == 'all' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-blue-600 hover:bg-slate-50' }}">
                Toutes
            </a>
            <a href="{{ route('admin.deliveries', ['status' => 'pending']) }}" 
                class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition {{ $status == 'pending' ? 'bg-amber-500 text-white shadow-sm' : 'text-slate-600 hover:text-amber-600 hover:bg-slate-50' }}">
                En Attente
            </a>
            <a href="{{ route('admin.deliveries', ['status' => 'in_transit']) }}" 
                class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition {{ $status == 'in_transit' ? 'bg-sky-600 text-white shadow-sm' : 'text-slate-600 hover:text-sky-600 hover:bg-slate-50' }}">
                En Transit
            </a>
            <a href="{{ route('admin.deliveries', ['status' => 'delivered']) }}" 
                class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition {{ $status == 'delivered' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-emerald-600 hover:bg-slate-50' }}">
                Livrées
            </a>
        </div>
    </div>

    <!-- Deliveries Table -->
    <div class="bg-white border border-slate-200 shadow-sm overflow-hidden">
        @if($deliveries->isEmpty())
            <div class="p-12 text-center text-slate-500 space-y-3 bg-slate-50">
                <i class="fa-solid fa-box-open text-4xl text-slate-400"></i>
                <p class="text-sm font-medium">Aucune livraison trouvée pour ce filtre.</p>
            </div>
        @else
            <div class="overflow-x-auto">
                <table class="w-full text-left text-sm text-slate-700">
                    <thead class="bg-slate-50 text-xs uppercase font-bold text-slate-500 border-b border-slate-200">
                        <tr>
                            <th class="px-6 py-4">Code Suivi</th>
                            <th class="px-6 py-4">Client</th>
                            <th class="px-6 py-4">Trajet (Départ &rarr; Arrivée)</th>
                            <th class="px-6 py-4">Destinataire (Appel)</th>
                            <th class="px-6 py-4">Livreur Assigné</th>
                            <th class="px-6 py-4">Tarif</th>
                            <th class="px-6 py-4">Paiement</th>
                            <th class="px-6 py-4 text-right">Statut</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                        @foreach($deliveries as $delivery)
                            <tr class="hover:bg-blue-50/50 transition">
                                <td class="px-6 py-4">
                                    <a href="{{ route('admin.deliveries.show', $delivery->id) }}" class="font-mono text-xs font-extrabold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200 hover:bg-blue-100">
                                        {{ $delivery->tracking_code }}
                                    </a>
                                    <p class="text-[11px] text-slate-500 mt-1.5">{{ $delivery->created_at?->format('d/m/Y H:i') }}</p>
                                </td>
                                <td class="px-6 py-4">
                                    <p class="font-bold text-slate-900">{{ $delivery->client->name ?? 'Client Inconnu' }}</p>
                                    <p class="text-xs text-slate-500">{{ $delivery->client->phone ?? '' }}</p>
                                </td>
                                <td class="px-6 py-4 max-w-xs">
                                    <div class="space-y-1">
                                        <p class="text-xs text-slate-800 font-semibold truncate">
                                            <i class="fa-solid fa-location-dot text-emerald-600 mr-1"></i> {{ $delivery->pickup_address }}
                                        </p>
                                        <p class="text-xs text-slate-500 font-medium truncate">
                                            <i class="fa-solid fa-flag-checkered text-rose-600 mr-1"></i> {{ $delivery->dropoff_address }}
                                        </p>
                                    </div>
                                </td>
                                <td class="px-6 py-4">
                                    <p class="font-bold text-slate-800">{{ $delivery->recipient_name }}</p>
                                    <a href="tel:{{ $delivery->recipient_phone }}" class="inline-flex items-center space-x-1.5 text-xs text-blue-600 hover:underline font-bold font-mono">
                                        <i class="fa-solid fa-phone text-blue-500"></i>
                                        <span>{{ $delivery->recipient_phone }}</span>
                                    </a>
                                </td>
                                <td class="px-6 py-4">
                                    @if($delivery->courier)
                                        <p class="font-bold text-slate-800">{{ $delivery->courier->name }}</p>
                                        <p class="text-xs text-slate-500">{{ $delivery->courier->phone }}</p>
                                    @else
                                        <span class="text-xs text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">En attente de livreur</span>
                                        @if($delivery->status === 'pending')
                                            <a href="{{ route('admin.deliveries.show', $delivery->id) }}" class="block mt-1.5 text-[11px] font-bold text-blue-600 hover:underline">
                                                <i class="fa-solid fa-stethoscope mr-1"></i>Pourquoi aucun livreur ?
                                            </a>
                                        @endif
                                    @endif
                                </td>
                                <td class="px-6 py-4">
                                    <span class="font-black text-slate-900">{{ number_format($delivery->delivery_fee, 0, ',', ' ') }} FCFA</span>
                                    @if($delivery->cod_amount > 0)
                                        <div class="mt-1">
                                            <span class="text-[10px] font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                                COD: {{ number_format($delivery->cod_amount, 0, ',', ' ') }} FCFA
                                            </span>
                                        </div>
                                    @endif
                                    <p class="mt-1 text-[11px] text-slate-500 font-semibold">
                                        <i class="fa-solid {{ \App\Support\Vehicles::icon($delivery->vehicle_type) }} mr-1"></i>{{ \App\Support\Vehicles::label($delivery->vehicle_type) }}
                                    </p>
                                </td>
                                <td class="px-6 py-4">
                                    @if($delivery->payment_method)
                                        <p class="text-xs font-bold text-slate-800">
                                            {{ \App\Services\Payments\PaymentService::METHODS[$delivery->payment_method] ?? $delivery->payment_method }}
                                        </p>
                                        <span class="inline-block mt-1 text-[10px] font-extrabold px-1.5 py-0.5 rounded border
                                            @if($delivery->payment_status === 'paid') text-emerald-700 bg-emerald-50 border-emerald-200
                                            @elseif($delivery->payment_status === 'pending') text-sky-700 bg-sky-50 border-sky-200
                                            @else text-amber-700 bg-amber-50 border-amber-200 @endif">
                                            {{ ['paid' => 'PAYÉ', 'pending' => 'EN ATTENTE', 'unpaid' => 'NON PAYÉ'][$delivery->payment_status] ?? strtoupper($delivery->payment_status) }}
                                        </span>
                                    @else
                                        <span class="text-[11px] text-slate-400 font-semibold">Facturé au marchand</span>
                                    @endif
                                </td>
                                <td class="px-6 py-4 text-right">
                                    <div class="space-y-1">
                                        <span class="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold
                                            @if($delivery->status == 'delivered') bg-emerald-50 text-emerald-800 border border-emerald-200
                                            @elseif($delivery->status == 'pending') bg-amber-50 text-amber-800 border border-amber-200
                                            @elseif($delivery->status == 'in_transit' || $delivery->status == 'picked_up') bg-sky-50 text-sky-800 border border-sky-200
                                            @else bg-rose-50 text-rose-800 border border-rose-200 @endif">
                                            <span>{{ strtoupper($delivery->status) }}</span>
                                        </span>

                                        @if($delivery->pod_photo_path || $delivery->recipient_signature_path)
                                            <div class="flex items-center justify-end space-x-2 text-[11px] font-semibold text-sky-600">
                                                @if($delivery->pod_photo_path)
                                                    <a href="{{ asset('storage/' . $delivery->pod_photo_path) }}" target="_blank" class="hover:underline">
                                                        <i class="fa-solid fa-camera"></i> Photo
                                                    </a>
                                                @endif
                                                @if($delivery->recipient_signature_path)
                                                    <a href="{{ asset('storage/' . $delivery->recipient_signature_path) }}" target="_blank" class="hover:underline">
                                                        <i class="fa-solid fa-signature"></i> Signature
                                                    </a>
                                                @endif
                                            </div>
                                        @endif

                                        @if($delivery->rating)
                                            <div class="flex items-center justify-end gap-1.5 text-[11px] font-bold text-slate-600">
                                                @include('admin.partials.stars', ['value' => $delivery->rating])
                                                <span>{{ $delivery->rating }}/5</span>
                                            </div>
                                        @endif
                                    </div>
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>

            <!-- Pagination -->
            <div class="p-4 border-t border-slate-100 bg-slate-50">
                {{ $deliveries->appends(['status' => $status])->links() }}
            </div>
        @endif
    </div>

</div>
@endsection
