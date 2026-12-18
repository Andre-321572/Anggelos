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

            <!-- Sections 1 à 4 : un bloc par type de course (moto, voiture, van, déménagement) -->
            <p class="text-sm text-slate-500">
                Prix d'une course = prix de base + prix au kilomètre × distance (estimée sur route).
                Exemple : 0 FCFA de base et 500 FCFA/km donnent 2 500 FCFA pour 5 km.
            </p>

            @foreach ($vehicles as $type => $vehicle)
                <div class="space-y-4 {{ $loop->first ? '' : 'pt-4 border-t border-slate-100' }}">
                    <h3 class="text-base font-bold text-slate-900 flex items-center space-x-2 border-b border-slate-100 pb-2">
                        <i class="fa-solid {{ $vehicle['icon'] }} text-blue-600"></i>
                        <span>{{ $vehicle['label'] }}</span>
                        @if ($type === \App\Support\Vehicles::TRUCK)
                            <span class="text-xs font-semibold text-slate-500">· courses proposées à tous les déménageurs de la ville</span>
                        @endif
                    </h3>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Prix de base (FCFA)</label>
                            <input type="number" min="0" name="{{ $vehicle['base_key'] }}" value="{{ old($vehicle['base_key'], $vehicle['base']) }}" required class="w-full text-sm font-bold border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none">
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Prix par kilomètre (FCFA/km)</label>
                            <input type="number" min="0" name="{{ $vehicle['per_km_key'] }}" value="{{ old($vehicle['per_km_key'], $vehicle['per_km']) }}" required class="w-full text-sm font-bold border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none">
                        </div>
                    </div>
                </div>
            @endforeach

            <!-- Section 5: Heures de Pointe -->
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
                    <p class="text-xs text-slate-500 mt-1">Une course moto, voiture ou van n'est proposée qu'aux livreurs en ligne, libres, ayant le véhicule demandé, situés à moins de cette distance du point de ramassage. Les déménagements sont proposés à tous les déménageurs en ligne et libres, sans limite de distance.</p>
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
