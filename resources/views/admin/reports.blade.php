@extends('admin.layout')

@section('title', 'Rapports & Exports Financiers')

@section('content')
<div class="space-y-6">

    <!-- Header & Period Filters -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
            <h1 class="text-2xl font-extrabold text-blue-900">Rapports & Analytics Comptables</h1>
            <p class="text-slate-500 text-sm font-medium">Synthèse des revenus, commissions plateforme, reversements et exports CSV.</p>
        </div>

        <div class="flex items-center space-x-3">
            <a href="{{ route('admin.reports.export') }}" class="inline-flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm px-4 py-2.5 rounded-xl shadow-sm transition">
                <i class="fa-solid fa-file-csv text-lg"></i>
                <span>Exporter CSV / Excel</span>
            </a>
        </div>
    </div>

    <!-- Filter Tabs -->
    <div class="flex items-center space-x-2 bg-white p-1.5 rounded-xl border border-slate-200 shadow-sm w-fit">
        <a href="{{ route('admin.reports', ['period' => '7_days']) }}" class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition {{ $period == '7_days' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50' }}">
            7 Derniers Jours
        </a>
        <a href="{{ route('admin.reports', ['period' => '30_days']) }}" class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition {{ $period == '30_days' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50' }}">
            30 Derniers Jours
        </a>
        <a href="{{ route('admin.reports', ['period' => 'all']) }}" class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition {{ $period == 'all' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50' }}">
            Historique Global
        </a>
    </div>

    <!-- Metrics Cards Grid -->
    <div class="grid grid-cols-1 md:grid-cols-4 gap-5">
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
            <p class="text-xs font-extrabold uppercase text-slate-500">Volume Livraisons</p>
            <p class="text-3xl font-black text-slate-900">{{ $totalVolume }}</p>
            <p class="text-xs text-slate-500 font-medium">Courses terminées</p>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
            <p class="text-xs font-extrabold uppercase text-blue-600">Chiffre d'Affaires Brut</p>
            <p class="text-3xl font-black text-blue-700">{{ number_format($totalTurnover, 0, ',', ' ') }} <span class="text-sm font-normal text-slate-500">FCFA</span></p>
            <p class="text-xs text-slate-500 font-medium">Valeur totale des courses</p>
        </div>

        <div class="bg-white rounded-2xl border border-emerald-200 bg-emerald-50/30 p-5 shadow-sm space-y-2">
            <p class="text-xs font-extrabold uppercase text-emerald-700">Commission Plateforme (15%)</p>
            <p class="text-3xl font-black text-emerald-700">{{ number_format($platformCommission, 0, ',', ' ') }} <span class="text-sm font-normal text-emerald-600">FCFA</span></p>
            <p class="text-xs text-emerald-600 font-medium">Revenu net Anggelos</p>
        </div>

        <div class="bg-white rounded-2xl border border-amber-200 bg-amber-50/30 p-5 shadow-sm space-y-2">
            <p class="text-xs font-extrabold uppercase text-amber-700">Cash Collecté (COD)</p>
            <p class="text-3xl font-black text-amber-700">{{ number_format($totalCodCollected, 0, ',', ' ') }} <span class="text-sm font-normal text-amber-600">FCFA</span></p>
            <p class="text-xs text-amber-600 font-medium">Espèces perçues par les livreurs</p>
        </div>
    </div>

</div>
@endsection
