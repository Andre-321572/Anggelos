@extends('admin.layout')

@section('title', 'Gestion des Litiges')

@section('content')
<div class="space-y-6">

    <!-- Header -->
    <div>
        <h1 class="text-2xl font-extrabold text-blue-900">Centre de Gestion des Litiges</h1>
        <p class="text-slate-500 text-sm font-medium">Arbitrage des réclamations clients et livreurs, médiation et résolutions.</p>
    </div>

    <!-- Disputes Table -->
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        @if($disputes->isEmpty())
            <div class="p-12 text-center text-slate-500 space-y-3 bg-slate-50">
                <i class="fa-solid fa-shield-cat text-4xl text-slate-400"></i>
                <p class="text-sm font-medium">Aucun litige ou réclamation signalé actuellement.</p>
            </div>
        @else
            <div class="overflow-x-auto">
                <table class="w-full text-left text-sm text-slate-700">
                    <thead class="bg-slate-50 text-xs uppercase font-bold text-slate-500 border-b border-slate-200">
                        <tr>
                            <th class="px-6 py-4"># Litige</th>
                            <th class="px-6 py-4">Commande</th>
                            <th class="px-6 py-4">Signalé par</th>
                            <th class="px-6 py-4">Motif / Description</th>
                            <th class="px-6 py-4 text-right">Statut & Action</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                        @foreach($disputes as $dispute)
                            <tr class="hover:bg-blue-50/50 transition">
                                <td class="px-6 py-4">
                                    <span class="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2 py-1 rounded">
                                        #LIT-{{ $dispute->id }}
                                    </span>
                                </td>
                                <td class="px-6 py-4">
                                    <span class="font-mono text-xs font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded">
                                        {{ $dispute->delivery->tracking_code ?? 'N/A' }}
                                    </span>
                                </td>
                                <td class="px-6 py-4">
                                    <p class="font-bold text-slate-900">{{ $dispute->user->name ?? 'Utilisateur' }}</p>
                                    <p class="text-xs text-slate-500 font-mono">{{ $dispute->user->phone ?? '' }}</p>
                                </td>
                                <td class="px-6 py-4 max-w-xs">
                                    <p class="text-xs font-bold text-rose-700 uppercase mb-0.5">{{ $dispute->issue_type }}</p>
                                    <p class="text-xs text-slate-600 truncate">{{ $dispute->description }}</p>
                                    @if($dispute->resolution_notes)
                                        <p class="text-[11px] text-emerald-700 font-medium mt-1 bg-emerald-50 p-1.5 rounded border border-emerald-200">
                                            <strong>Résolution :</strong> {{ $dispute->resolution_notes }}
                                        </p>
                                    @endif
                                </td>
                                <td class="px-6 py-4 text-right">
                                    @if($dispute->status == 'open')
                                        <button onclick="openResolveModal('{{ $dispute->id }}', '{{ $dispute->delivery->tracking_code ?? '' }}')" 
                                            class="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg shadow-sm transition">
                                            Résoudre Litige
                                        </button>
                                    @else
                                        <span class="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            ✓ {{ strtoupper($dispute->status) }}
                                        </span>
                                    @endif
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
            <div class="p-4 border-t border-slate-100 bg-slate-50">
                {{ $disputes->links() }}
            </div>
        @endif
    </div>

</div>

<!-- Resolve Dispute Modal -->
<div id="resolveModal" class="hidden fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
    <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 class="font-extrabold text-lg text-slate-900">Arbitrer le Litige</h3>
            <button onclick="document.getElementById('resolveModal').classList.add('hidden')" class="text-slate-400 hover:text-slate-600">
                <i class="fa-solid fa-xmark text-lg"></i>
            </button>
        </div>

        <form id="resolveForm" action="" method="POST" class="space-y-4">
            @csrf
            <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Décision Admin</label>
                <select name="status" required class="w-full text-sm border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none">
                    <option value="resolved">Résolu (Remboursement / Accord trouvé)</option>
                    <option value="dismissed">Classé sans suite (Réclamation non fondée)</option>
                </select>
            </div>

            <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Raison & Notes d'Arbitrage</label>
                <textarea name="resolution_notes" required rows="3" placeholder="Saisissez la note de résolution..." class="w-full text-sm border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none"></textarea>
            </div>

            <div class="pt-2 flex items-center justify-end space-x-3">
                <button type="button" onclick="document.getElementById('resolveModal').classList.add('hidden')" class="px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100 rounded-xl">Annuler</button>
                <button type="submit" class="px-4 py-2 text-sm font-bold bg-blue-600 text-white hover:bg-blue-700 rounded-xl shadow-sm">Valider l'Arbitrage</button>
            </div>
        </form>
    </div>
</div>

<script>
    function openResolveModal(id, trackingCode) {
        document.getElementById('resolveForm').action = "/admin/disputes/" + id + "/resolve";
        document.getElementById('resolveModal').classList.remove('hidden');
    }
</script>
@endsection
