@extends('admin.layout')

@section('title', 'Inspection KYC Livreur - ' . $courier->user->name)

@section('content')
<div class="space-y-6">

    <!-- Header Navigation -->
    <div class="flex items-center justify-between">
        <a href="{{ route('admin.couriers') }}" class="inline-flex items-center space-x-2 text-slate-600 hover:text-blue-600 transition text-sm font-bold">
            <i class="fa-solid fa-arrow-left"></i>
            <span>Retour à la liste des livreurs</span>
        </a>
        <div class="flex items-center space-x-2">
            <span class="text-xs text-slate-500 font-semibold">Statut Actuel :</span>
            @if($courier->status === 'pending')
                <span class="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">En Attente Validation</span>
            @elseif($courier->status === 'approved')
                <span class="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">Approuvé</span>
            @else
                <span class="px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">Rejeté</span>
            @endif
        </div>
    </div>

    <!-- Courier Summary Header Card -->
    <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div class="flex items-center space-x-4">
            <div class="w-16 h-16 rounded-2xl bg-blue-600 flex items-center justify-center text-white font-black text-2xl shadow-md">
                {{ strtoupper(substr($courier->user->name, 0, 1)) }}
            </div>
            <div>
                <h1 class="text-2xl font-black text-slate-900">{{ $courier->user->name }}</h1>
                <p class="text-sm text-slate-500 flex items-center space-x-4 mt-1 font-medium">
                    <span><i class="fa-solid fa-phone text-blue-600 mr-1"></i> {{ $courier->user->phone }}</span>
                    <span><i class="fa-solid fa-envelope text-emerald-600 mr-1"></i> {{ $courier->user->email }}</span>
                </p>
                <p class="mt-2 flex items-center gap-2 text-sm text-slate-500">
                    @if($rating && $rating->total)
                        @include('admin.partials.stars', ['value' => $rating->average, 'size' => 'text-sm'])
                        <span class="font-bold text-slate-800">{{ number_format($rating->average, 1, ',', ' ') }} / 5</span>
                        <span>· {{ $rating->total }} avis</span>
                    @else
                        <i class="fa-regular fa-star text-slate-300"></i>
                        <span>Pas encore noté</span>
                    @endif
                </p>
            </div>
        </div>

        <!-- Action Decision Buttons -->
        <div class="flex items-center space-x-3">
            @if($courier->status !== 'approved')
                <form action="{{ route('admin.couriers.approve', $courier->id) }}" method="POST">
                    @csrf
                    <button type="submit" onclick="return confirm('Voulez-vous vraiment approuver ce livreur ?')" 
                        class="px-5 py-3 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 transition shadow-md flex items-center space-x-2">
                        <i class="fa-solid fa-check-circle"></i>
                        <span>Approuver le Livreur</span>
                    </button>
                </form>
            @endif

            @if($courier->status !== 'rejected')
                <button type="button" onclick="document.getElementById('rejectModal').classList.remove('hidden')"
                    class="px-5 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold text-sm hover:bg-rose-100 transition flex items-center space-x-2">
                    <i class="fa-solid fa-ban"></i>
                    <span>Rejeter le Dossier</span>
                </button>
            @endif
        </div>
    </div>

    @if($courier->rejection_reason)
        <div class="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium">
            <strong>Motif du rejet précédent :</strong> {{ $courier->rejection_reason }}
        </div>
    @endif

    <!-- KYC Documents Quad Display Cards -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        <!-- Card 1: ID Card Recto -->
        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between">
                <div>
                    <h2 class="text-lg font-bold text-slate-900 flex items-center space-x-2">
                        <i class="fa-solid fa-id-card text-blue-600"></i>
                        <span>Pièce d'Identité - RECTO ({{ $courier->id_card_type }})</span>
                    </h2>
                    <p class="text-xs text-slate-500 font-medium">Numéro : {{ $courier->id_card_number ?? 'Non renseigné' }}</p>
                </div>
            </div>

            <div class="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 p-2 flex items-center justify-center">
                @if($courier->id_card_recto_path || $courier->id_card_image_path)
                    <img src="{{ asset('storage/' . ($courier->id_card_recto_path ?? $courier->id_card_image_path)) }}" alt="Pièce d'identité Recto" 
                        class="max-h-[300px] w-auto object-contain rounded-lg hover:scale-105 transition duration-300">
                @else
                    <div class="p-12 text-slate-400 text-sm font-medium">Aucune photo Recto fournie</div>
                @endif
            </div>
        </div>

        <!-- Card 2: ID Card Verso -->
        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between">
                <div>
                    <h2 class="text-lg font-bold text-slate-900 flex items-center space-x-2">
                        <i class="fa-solid fa-id-card text-indigo-600"></i>
                        <span>Pièce d'Identité - VERSO ({{ $courier->id_card_type }})</span>
                    </h2>
                    <p class="text-xs text-slate-500 font-medium">Contrôle visuel du verso</p>
                </div>
            </div>

            <div class="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 p-2 flex items-center justify-center">
                @if($courier->id_card_verso_path)
                    <img src="{{ asset('storage/' . $courier->id_card_verso_path) }}" alt="Pièce d'identité Verso" 
                        class="max-h-[300px] w-auto object-contain rounded-lg hover:scale-105 transition duration-300">
                @else
                    <div class="p-12 text-slate-400 text-sm font-medium">Aucune photo Verso fournie</div>
                @endif
            </div>
        </div>

        <!-- Card 3: Photo de la Plaque -->
        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between">
                <div>
                    <h2 class="text-lg font-bold text-slate-900 flex items-center space-x-2">
                        <i class="fa-solid fa-rectangle-list text-amber-600"></i>
                        <span>Photo de la Plaque d'Immatriculation</span>
                    </h2>
                    <p class="text-xs text-slate-500 font-medium">Numéro de Plaque : {{ $courier->vehicle_plate ?? 'Non renseigné' }}</p>
                </div>
            </div>

            <div class="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 p-2 flex items-center justify-center">
                @if($courier->vehicle_plate_photo_path)
                    <img src="{{ asset('storage/' . $courier->vehicle_plate_photo_path) }}" alt="Photo Plaque" 
                        class="max-h-[300px] w-auto object-contain rounded-lg hover:scale-105 transition duration-300">
                @else
                    <div class="p-12 text-slate-400 text-sm font-medium">Aucune photo de plaque fournie</div>
                @endif
            </div>
        </div>

        <!-- Card 4: Photo d'ensemble du Véhicule -->
        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div class="flex items-center justify-between">
                <div>
                    <h2 class="text-lg font-bold text-slate-900 flex items-center space-x-2">
                        <i class="fa-solid fa-motorcycle text-emerald-600"></i>
                        <span>Vue d'ensemble du Moyen de Transport ({{ \App\Support\Vehicles::label($courier->vehicle_type) }})</span>
                    </h2>
                    <p class="text-xs text-slate-500 font-medium">Vérification de l'état du véhicule</p>
                </div>
            </div>

            <div class="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 p-2 flex items-center justify-center">
                @if($courier->vehicle_photo_path)
                    <img src="{{ asset('storage/' . $courier->vehicle_photo_path) }}" alt="Photo du Véhicule" 
                        class="max-h-[300px] w-auto object-contain rounded-lg hover:scale-105 transition duration-300">
                @else
                    <div class="p-12 text-slate-400 text-sm font-medium">Aucune photo du véhicule fournie</div>
                @endif
            </div>
        </div>

    </div>

</div>

<!-- Rejection Reason Modal -->
<div id="rejectModal" class="hidden fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
    <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full space-y-5">
        <h3 class="text-lg font-bold text-slate-900">Motif du Rejet KYC</h3>
        <p class="text-xs text-slate-500 font-medium">Indiquez la raison du refus (ex: Photo d'identité floue, document expiré).</p>

        <form action="{{ route('admin.couriers.reject', $courier->id) }}" method="POST" class="space-y-4">
            @csrf
            <textarea name="rejection_reason" required rows="3" 
                class="w-full p-3 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:border-rose-600 font-medium"
                placeholder="Exemple: La photo de la carte d'identité est illisible. Merci d'envoyer une photo nette."></textarea>

            <div class="flex items-center justify-end space-x-3">
                <button type="button" onclick="document.getElementById('rejectModal').classList.add('hidden')"
                    class="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200">
                    Annuler
                </button>
                <button type="submit" 
                    class="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 shadow-sm">
                    Confirmer le Rejet
                </button>
            </div>
        </form>
    </div>
</div>
@endsection
