@extends('admin.layout')

@section('title', 'Clients')

@section('content')
<div class="space-y-6">

    <!-- En-tête -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
            <h1 class="text-2xl font-extrabold text-blue-900">Clients</h1>
            <p class="text-slate-500 text-sm font-medium">Toutes les personnes inscrites sur l'application pour envoyer des colis ou déménager.</p>
        </div>
    </div>

    <!-- Chiffres clés -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white p-5 border border-slate-200 shadow-sm">
            <p class="text-slate-500 text-xs font-bold uppercase tracking-wider">Clients inscrits</p>
            <p class="mt-2 text-3xl font-black text-slate-900">{{ number_format($stats['total'], 0, ',', ' ') }}</p>
        </div>
        <div class="bg-white p-5 border border-slate-200 shadow-sm">
            <p class="text-slate-500 text-xs font-bold uppercase tracking-wider">Aujourd'hui</p>
            <p class="mt-2 text-3xl font-black text-sky-600">{{ number_format($stats['today'], 0, ',', ' ') }}</p>
        </div>
        <div class="bg-white p-5 border border-slate-200 shadow-sm">
            <p class="text-slate-500 text-xs font-bold uppercase tracking-wider">7 derniers jours</p>
            <p class="mt-2 text-3xl font-black text-blue-700">{{ number_format($stats['week'], 0, ',', ' ') }}</p>
        </div>
        <div class="bg-white p-5 border border-slate-200 shadow-sm">
            <p class="text-slate-500 text-xs font-bold uppercase tracking-wider">Ont déjà commandé</p>
            <p class="mt-2 text-3xl font-black text-emerald-600">{{ number_format($stats['ordering'], 0, ',', ' ') }}</p>
        </div>
    </div>

    <!-- Recherche et filtres -->
    <form method="GET" action="{{ route('admin.clients') }}" class="bg-white border border-slate-200 shadow-sm p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div class="relative flex-1">
            <i class="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
            <input type="search" name="q" value="{{ $search }}" placeholder="Nom, téléphone ou e-mail"
                class="w-full pl-10 pr-3 py-2.5 border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:border-blue-400 focus:bg-white">
        </div>
        <select name="period" class="px-3 py-2.5 border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700">
            <option value="all" @selected($period === 'all')>Toutes les dates d'inscription</option>
            <option value="today" @selected($period === 'today')>Inscrits aujourd'hui</option>
            <option value="week" @selected($period === 'week')>7 derniers jours</option>
            <option value="month" @selected($period === 'month')>30 derniers jours</option>
        </select>
        <select name="status" class="px-3 py-2.5 border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700">
            <option value="all" @selected($status === 'all')>Tous les comptes</option>
            <option value="active" @selected($status === 'active')>Actifs</option>
            <option value="suspended" @selected($status === 'suspended')>Suspendus</option>
        </select>
        <button type="submit" class="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 transition">
            <i class="fa-solid fa-filter"></i>
            <span>Filtrer</span>
        </button>
        @if($search !== '' || $period !== 'all' || $status !== 'all')
            <a href="{{ route('admin.clients') }}" class="text-sm font-bold text-slate-500 hover:text-blue-700 text-center">Effacer</a>
        @endif
    </form>

    <!-- Liste -->
    <div class="bg-white border border-slate-200 shadow-sm overflow-hidden">
        @if($clients->isEmpty())
            <div class="p-12 text-center text-slate-500 space-y-3 bg-slate-50">
                <i class="fa-solid fa-users-slash text-4xl text-slate-400"></i>
                <p class="text-sm font-medium">Aucun client ne correspond à cette recherche.</p>
            </div>
        @else
            <div class="overflow-x-auto">
                <table class="w-full text-left text-sm text-slate-700">
                    <thead class="bg-slate-50 text-xs uppercase font-bold text-slate-500 border-b border-slate-200">
                        <tr>
                            <th class="px-6 py-4">Client</th>
                            <th class="px-6 py-4">Contact</th>
                            <th class="px-6 py-4">Inscription</th>
                            <th class="px-6 py-4">Courses</th>
                            <th class="px-6 py-4">Dépensé</th>
                            <th class="px-6 py-4">Compte</th>
                            <th class="px-6 py-4 text-right">Action</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                        @foreach($clients as $client)
                            <tr class="hover:bg-blue-50/50 transition">
                                <td class="px-6 py-4">
                                    <div class="flex items-center space-x-3">
                                        <div class="w-10 h-10 rounded-full bg-sky-50 text-sky-700 font-bold border border-sky-100 flex items-center justify-center shrink-0">
                                            {{ mb_strtoupper(mb_substr($client->name, 0, 1)) }}
                                        </div>
                                        <div>
                                            <p class="font-bold text-slate-900">{{ $client->name }}</p>
                                            @if($client->created_at && $client->created_at->gte(now()->subDay()))
                                                <span class="inline-block mt-0.5 text-[10px] font-extrabold text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.5">NOUVEAU</span>
                                            @endif
                                        </div>
                                    </div>
                                </td>
                                <td class="px-6 py-4">
                                    <a href="tel:{{ $client->phone }}" class="text-slate-800 font-semibold hover:text-blue-700">{{ $client->phone }}</a>
                                    <p class="text-xs text-slate-500">{{ $client->email }}</p>
                                </td>
                                <td class="px-6 py-4">
                                    <p class="font-semibold text-slate-800">{{ $client->created_at?->format('d/m/Y') }}</p>
                                    <p class="text-xs text-slate-500">{{ $client->created_at?->format('H:i') }} · {{ $client->created_at?->locale('fr')->diffForHumans() }}</p>
                                </td>
                                <td class="px-6 py-4">
                                    <p class="font-bold text-slate-900">{{ $client->deliveries_count }}</p>
                                    <p class="text-xs text-slate-500">
                                        {{ $client->delivered_count }} livrée(s)@if($client->active_count) · <span class="text-sky-700 font-semibold">{{ $client->active_count }} en cours</span>@endif
                                    </p>
                                </td>
                                <td class="px-6 py-4 font-bold text-slate-900">
                                    {{ number_format((float) $client->spent, 0, ',', ' ') }} <span class="text-xs text-slate-400">FCFA</span>
                                </td>
                                <td class="px-6 py-4">
                                    @if($client->is_active)
                                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                                            <i class="fa-solid fa-circle-check text-emerald-600"></i> Actif
                                        </span>
                                    @else
                                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                                            <i class="fa-solid fa-ban text-rose-600"></i> Suspendu
                                        </span>
                                    @endif
                                </td>
                                <td class="px-6 py-4 text-right">
                                    <a href="{{ route('admin.clients.show', $client->id) }}"
                                        class="inline-flex items-center gap-2 px-3.5 py-2 bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition shadow-sm">
                                        <i class="fa-solid fa-eye"></i>
                                        <span>Voir la fiche</span>
                                    </a>
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>

            <div class="p-4 border-t border-slate-100 bg-slate-50">
                {{ $clients->links() }}
            </div>
        @endif
    </div>

</div>
@endsection
