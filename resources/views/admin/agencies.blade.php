@extends('admin.layout')

@section('title', 'Agences Logistiques Partenaires')

@section('content')
<div class="space-y-6">

    <!-- Header & Create Agency Modal Trigger -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
            <h1 class="text-2xl font-extrabold text-blue-900">Agences Logistiques Partenaires</h1>
            <p class="text-slate-500 text-sm font-medium">Gestion des sociétés de livraison partenaires, répartition des flottes et commissions.</p>
        </div>

        <button onclick="document.getElementById('newAgencyModal').classList.remove('hidden')" 
            class="inline-flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm px-4 py-2.5 rounded-xl shadow-sm transition">
            <i class="fa-solid fa-plus"></i>
            <span>Nouvelle Agence Partenaire</span>
        </button>
    </div>

    <!-- Agencies Table -->
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        @if($agencies->isEmpty())
            <div class="p-12 text-center text-slate-500 space-y-3 bg-slate-50">
                <i class="fa-solid fa-building text-4xl text-slate-400"></i>
                <p class="text-sm font-medium">Aucune agence partenaire enregistrée pour le moment.</p>
            </div>
        @else
            <div class="overflow-x-auto">
                <table class="w-full text-left text-sm text-slate-700">
                    <thead class="bg-slate-50 text-xs uppercase font-bold text-slate-500 border-b border-slate-200">
                        <tr>
                            <th class="px-6 py-4">Nom de l'Agence</th>
                            <th class="px-6 py-4">Contact</th>
                            <th class="px-6 py-4">Livreurs Rattachés</th>
                            <th class="px-6 py-4">Taux Commission (%)</th>
                            <th class="px-6 py-4 text-right">Statut</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                        @foreach($agencies as $agency)
                            <tr class="hover:bg-blue-50/50 transition">
                                <td class="px-6 py-4">
                                    <div class="flex items-center space-x-3">
                                        <div class="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-sm">
                                            <i class="fa-solid fa-building"></i>
                                        </div>
                                        <div>
                                            <p class="font-bold text-slate-900">{{ $agency->name }}</p>
                                            <p class="text-xs text-slate-500">{{ $agency->address ?? 'Lomé, Togo' }}</p>
                                        </div>
                                    </div>
                                </td>
                                <td class="px-6 py-4">
                                    <p class="font-semibold text-slate-800">{{ $agency->email }}</p>
                                    <p class="text-xs text-slate-500 font-mono">{{ $agency->phone }}</p>
                                </td>
                                <td class="px-6 py-4">
                                    <span class="inline-flex items-center space-x-1 font-bold text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg">
                                        <i class="fa-solid fa-motorcycle text-slate-500 mr-1"></i>
                                        {{ $agency->couriers_count }} Livreurs
                                    </span>
                                </td>
                                <td class="px-6 py-4 font-black text-purple-700">
                                    {{ number_format($agency->commission_rate, 2) }}%
                                </td>
                                <td class="px-6 py-4 text-right">
                                    @if($agency->is_active)
                                        <span class="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            ✓ Active
                                        </span>
                                    @else
                                        <span class="px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                            Inactive
                                        </span>
                                    @endif
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
            <div class="p-4 border-t border-slate-100 bg-slate-50">
                {{ $agencies->links() }}
            </div>
        @endif
    </div>

</div>

<!-- New Agency Modal -->
<div id="newAgencyModal" class="hidden fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
    <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 class="font-extrabold text-lg text-slate-900">Créer une Agence Partenaire</h3>
            <button onclick="document.getElementById('newAgencyModal').classList.add('hidden')" class="text-slate-400 hover:text-slate-600">
                <i class="fa-solid fa-xmark text-lg"></i>
            </button>
        </div>

        <form action="{{ route('admin.agencies.store') }}" method="POST" class="space-y-4">
            @csrf
            <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Nom de l'Agence / Entreprise</label>
                <input type="text" name="name" required placeholder="Ex: Express Logistics Togo Sarl" class="w-full text-sm border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none">
            </div>

            <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Adresse E-mail Officielle</label>
                <input type="email" name="email" required placeholder="contact@expresstogo.com" class="w-full text-sm border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none">
            </div>

            <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Téléphone Direct</label>
                <input type="text" name="phone" required placeholder="+22890001122" class="w-full text-sm border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none">
            </div>

            <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Adresse / Siège Social</label>
                <input type="text" name="address" placeholder="Rue des Nîmes, Tokoin, Lomé" class="w-full text-sm border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none">
            </div>

            <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Taux de Commission Agence (%)</label>
                <input type="number" name="commission_rate" step="0.5" value="10.0" required class="w-full text-sm border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none">
            </div>

            <div class="pt-2 flex items-center justify-end space-x-3">
                <button type="button" onclick="document.getElementById('newAgencyModal').classList.add('hidden')" class="px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100 rounded-xl">Annuler</button>
                <button type="submit" class="px-4 py-2 text-sm font-bold bg-blue-600 text-white hover:bg-blue-700 rounded-xl shadow-sm">Créer l'Agence</button>
            </div>
        </form>
    </div>
</div>
@endsection
