@extends('admin.layout')

@section('title', 'Grille Tarifaire Dynamique')

@section('content')
<div class="space-y-6">

    <!-- Header -->
    <div>
        <h1 class="text-2xl font-extrabold text-blue-900">Configuration de la Grille Tarifaire Dynamique</h1>
        <p class="text-slate-500 text-sm font-medium">Réglage en temps réel des tarifs de base, prix au kilomètre et coefficient d'heures de pointe.</p>
    </div>

    <!-- Pricing Settings Card -->
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 max-w-3xl">
        <form action="{{ route('admin.pricing.update') }}" method="POST" class="space-y-6">
            @csrf

            <!-- Section 1: Moto -->
            <div class="space-y-4">
                <h3 class="text-base font-bold text-slate-900 flex items-center space-x-2 border-b border-slate-100 pb-2">
                    <i class="fa-solid fa-motorcycle text-amber-500"></i>
                    <span>Tarification Engins à Deux Roues (Motos)</span>
                </h3>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Tarif de Base (FCFA)</label>
                        <input type="number" name="base_fee_motorcycle" value="{{ $settings['base_fee_motorcycle'] }}" required class="w-full text-sm font-bold border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Tarif par Kilomètre (FCFA/km)</label>
                        <input type="number" name="per_km_rate_motorcycle" value="{{ $settings['per_km_rate_motorcycle'] }}" required class="w-full text-sm font-bold border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none">
                    </div>
                </div>
            </div>

            <!-- Section 2: Voiture / Camionnette -->
            <div class="space-y-4 pt-4 border-t border-slate-100">
                <h3 class="text-base font-bold text-slate-900 flex items-center space-x-2 border-b border-slate-100 pb-2">
                    <i class="fa-solid fa-car text-blue-500"></i>
                    <span>Tarification Véhicules à Quatre Roues (Voitures / Vans)</span>
                </h3>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Tarif de Base (FCFA)</label>
                        <input type="number" name="base_fee_car" value="{{ $settings['base_fee_car'] }}" required class="w-full text-sm font-bold border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Tarif par Kilomètre (FCFA/km)</label>
                        <input type="number" name="per_km_rate_car" value="{{ $settings['per_km_rate_car'] }}" required class="w-full text-sm font-bold border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none">
                    </div>
                </div>
            </div>

            <!-- Section 3: Heures de Pointe -->
            <div class="space-y-4 pt-4 border-t border-slate-100">
                <h3 class="text-base font-bold text-slate-900 flex items-center space-x-2 border-b border-slate-100 pb-2">
                    <i class="fa-solid fa-bolt text-amber-500"></i>
                    <span>Coefficient Heures de Pointe (Rush Hour Surge)</span>
                </h3>

                <div>
                    <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Multiplicateur (Ex: 1.20 = +20% de majoration)</label>
                    <input type="number" step="0.05" name="surge_multiplier" value="{{ $settings['surge_multiplier'] }}" required class="w-full text-sm font-bold border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none">
                    <p class="text-xs text-slate-500 mt-1">S'applique automatiquement pendant les créneaux 7h-9h et 17h-19h à Lomé.</p>
                </div>
            </div>

            <!-- Section 4: Attribution des courses -->
            <div class="space-y-4 pt-4 border-t border-slate-100">
                <h3 class="text-base font-bold text-slate-900 flex items-center space-x-2 border-b border-slate-100 pb-2">
                    <i class="fa-solid fa-location-crosshairs text-blue-600"></i>
                    <span>Attribution des Courses aux Livreurs Proches</span>
                </h3>

                <div>
                    <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Rayon de recherche (km)</label>
                    <input type="number" step="0.5" min="1" max="50" name="dispatch_radius_km" value="{{ $settings['dispatch_radius_km'] }}" class="w-full text-sm font-bold border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none">
                    <p class="text-xs text-slate-500 mt-1">Une course n'est proposée qu'aux livreurs en ligne, ayant le véhicule demandé, situés à moins de cette distance du point de ramassage.</p>
                </div>
            </div>

            <div class="pt-4">
                <button type="submit" class="bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm px-6 py-3 rounded-xl shadow-sm transition">
                    Enregistrer la Nouvelle Grille Tarifaire
                </button>
            </div>
        </form>
    </div>

</div>
@endsection
