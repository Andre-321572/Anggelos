@extends('admin.layout')

@section('title', 'Gestion & Modération KYC Livreurs')

@section('content')
<div class="space-y-6">

    <!-- Title & Filter Tabs -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
            <h1 class="text-2xl font-extrabold text-blue-900">Validation KYC des Livreurs</h1>
            <p class="text-slate-500 text-sm font-medium">Vérification des cartes d'identité, moyens de transport et statut d'approbation.</p>
        </div>

        <!-- Filter Status Tabs -->
        <div class="flex items-center space-x-2 bg-white p-1.5 rounded-xl border border-slate-200 shadow-sm">
            <a href="{{ route('admin.couriers', ['status' => 'all']) }}" 
                class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition {{ $status == 'all' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-blue-600 hover:bg-slate-50' }}">
                Tous
            </a>
            <a href="{{ route('admin.couriers', ['status' => 'pending']) }}" 
                class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 {{ $status == 'pending' ? 'bg-amber-500 text-white shadow-sm' : 'text-slate-600 hover:text-amber-600 hover:bg-slate-50' }}">
                <span>En Attente</span>
                @php $pCount = \App\Models\CourierProfile::where('status', 'pending')->count(); @endphp
                @if($pCount > 0)<span class="bg-amber-700 text-white text-[10px] px-1.5 py-0.2 rounded-full font-bold">{{ $pCount }}</span>@endif
            </a>
            <a href="{{ route('admin.couriers', ['status' => 'approved']) }}" 
                class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition {{ $status == 'approved' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-emerald-600 hover:bg-slate-50' }}">
                Approuvés
            </a>
            <a href="{{ route('admin.couriers', ['status' => 'rejected']) }}" 
                class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition {{ $status == 'rejected' ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-600 hover:text-rose-600 hover:bg-slate-50' }}">
                Rejetés
            </a>
        </div>
    </div>

    <!-- Couriers Table -->
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        @if($couriers->isEmpty())
            <div class="p-12 text-center text-slate-500 space-y-3 bg-slate-50">
                <i class="fa-solid fa-folder-open text-4xl text-slate-400"></i>
                <p class="text-sm font-medium">Aucun livreur trouvé pour ce filtre.</p>
            </div>
        @else
            <div class="overflow-x-auto">
                <table class="w-full text-left text-sm text-slate-700">
                    <thead class="bg-slate-50 text-xs uppercase font-bold text-slate-500 border-b border-slate-200">
                        <tr>
                            <th class="px-6 py-4">Livreur</th>
                            <th class="px-6 py-4">Contact</th>
                            <th class="px-6 py-4">Véhicule / Engin</th>
                            <th class="px-6 py-4">Pièce d'Identité</th>
                            <th class="px-6 py-4">Statut KYC</th>
                            <th class="px-6 py-4 text-right">Action</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                        @foreach($couriers as $courier)
                            <tr class="hover:bg-blue-50/50 transition">
                                <td class="px-6 py-4">
                                    <div class="flex items-center space-x-3">
                                        <div class="w-10 h-10 rounded-full bg-blue-50 text-blue-700 font-bold border border-blue-100 flex items-center justify-center">
                                            {{ strtoupper(substr($courier->user->name, 0, 1)) }}
                                        </div>
                                        <div>
                                            <p class="font-bold text-slate-900">{{ $courier->user->name }}</p>
                                            <p class="text-xs text-slate-500">Inscrit le {{ $courier->created_at->format('d/m/Y') }}</p>
                                        </div>
                                    </div>
                                </td>
                                <td class="px-6 py-4">
                                    <p class="text-slate-800 font-semibold">{{ $courier->user->phone }}</p>
                                    <p class="text-xs text-slate-500">{{ $courier->user->email }}</p>
                                </td>
                                <td class="px-6 py-4">
                                    <span class="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-100 text-xs font-bold text-blue-800">
                                        <i class="fa-solid {{ \App\Support\Vehicles::icon($courier->vehicle_type) }} text-blue-600"></i>
                                        <span>{{ \App\Support\Vehicles::label($courier->vehicle_type) }}</span>
                                    </span>
                                    @if($courier->vehicle_plate)
                                        <p class="text-xs text-slate-500 mt-1 font-mono">Plaque: {{ $courier->vehicle_plate }}</p>
                                    @endif
                                    <p class="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                                        @if($courier->rating_count)
                                            @include('admin.partials.stars', ['value' => $courier->rating_average])
                                            <span class="font-semibold text-slate-700">{{ number_format($courier->rating_average, 1, ',', ' ') }}</span>
                                            <span>({{ $courier->rating_count }} avis)</span>
                                        @else
                                            <span>Pas encore noté</span>
                                        @endif
                                    </p>
                                </td>
                                <td class="px-6 py-4">
                                    <span class="text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg">
                                        {{ $courier->id_card_type }}
                                    </span>
                                </td>
                                <td class="px-6 py-4">
                                    @if($courier->status === 'pending')
                                        <span class="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold animate-pulse">
                                            <i class="fa-solid fa-clock text-amber-600"></i>
                                            <span>En Attente Validation</span>
                                        </span>
                                    @elseif($courier->status === 'approved')
                                        <span class="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                                            <i class="fa-solid fa-circle-check text-emerald-600"></i>
                                            <span>Approuvé</span>
                                        </span>
                                    @else
                                        <span class="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                                            <i class="fa-solid fa-circle-xmark text-rose-600"></i>
                                            <span>Rejeté</span>
                                        </span>
                                    @endif
                                </td>
                                <td class="px-6 py-4 text-right">
                                    <a href="{{ route('admin.couriers.show', $courier->id) }}" 
                                        class="inline-flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition shadow-sm">
                                        <i class="fa-solid fa-eye"></i>
                                        <span>Inspecter KYC</span>
                                    </a>
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>

            <!-- Pagination -->
            <div class="p-4 border-t border-slate-100 bg-slate-50">
                {{ $couriers->appends(['status' => $status])->links() }}
            </div>
        @endif
    </div>

</div>
@endsection
