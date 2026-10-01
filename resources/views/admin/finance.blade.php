@extends('admin.layout')

@section('title', 'Finances & Virements Mobile Money')

@section('content')
<div class="space-y-6">

    <!-- Header Section -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
            <h1 class="text-2xl font-black text-slate-900 tracking-tight">Gestion Financière & Virements Mobile Money</h1>
            <p class="text-sm text-slate-500 font-medium mt-1">
                Suivi des commissions de la plateforme (15%) et validation des retraits d'argent soumis par les livreurs (T-Money, Flooz, Wave).
            </p>
        </div>
    </div>

    <!-- Key Financial Metrics Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <!-- Card 1: Total Platform Commissions -->
        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center space-x-4">
            <div class="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-xl border border-emerald-100 shrink-0">
                <i class="fa-solid fa-sack-dollar"></i>
            </div>
            <div>
                <p class="text-xs text-slate-500 font-bold uppercase tracking-wider">Commissions Plateforme (15%)</p>
                <p class="text-2xl font-black text-slate-900 mt-1">{{ number_format($stats['total_platform_revenue'], 0, ',', ' ') }} <span class="text-xs text-emerald-600 font-bold">FCFA</span></p>
            </div>
        </div>

        <!-- Card 2: Total Payouts Executed -->
        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center space-x-4">
            <div class="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xl border border-blue-100 shrink-0">
                <i class="fa-solid fa-money-bill-transfer"></i>
            </div>
            <div>
                <p class="text-xs text-slate-500 font-bold uppercase tracking-wider">Virements Effectués (85%)</p>
                <p class="text-2xl font-black text-slate-900 mt-1">{{ number_format($stats['total_courier_payouts'], 0, ',', ' ') }} <span class="text-xs text-blue-600 font-bold">FCFA</span></p>
            </div>
        </div>

        <!-- Card 3: Pending Payouts Count -->
        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center space-x-4">
            <div class="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold text-xl border border-amber-100 shrink-0">
                <i class="fa-solid fa-clock-rotate-left"></i>
            </div>
            <div>
                <p class="text-xs text-slate-500 font-bold uppercase tracking-wider">Retraits en Attente</p>
                <p class="text-2xl font-black text-amber-600 mt-1">{{ $stats['pending_payouts_count'] }} <span class="text-xs text-slate-400 font-semibold">demandes</span></p>
            </div>
        </div>

        <!-- Card 4: Pending Payout Amount -->
        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center space-x-4">
            <div class="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold text-xl border border-purple-100 shrink-0">
                <i class="fa-solid fa-hand-holding-dollar"></i>
            </div>
            <div>
                <p class="text-xs text-slate-500 font-bold uppercase tracking-wider">Montant Total à Virer</p>
                <p class="text-2xl font-black text-purple-700 mt-1">{{ number_format($stats['pending_payouts_amount'], 0, ',', ' ') }} <span class="text-xs text-purple-600 font-bold">FCFA</span></p>
            </div>
        </div>
    </div>

    <!-- Payout Requests Table -->
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden space-y-4 p-6">
        <div class="flex items-center justify-between">
            <h2 class="text-lg font-bold text-slate-900 flex items-center space-x-2">
                <i class="fa-solid fa-list-check text-emerald-600"></i>
                <span>Demandes de Retrait Mobile Money (Cash-Out)</span>
            </h2>
        </div>

        @if(session('success'))
            <div class="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-bold flex items-center space-x-2">
                <i class="fa-solid fa-circle-check"></i>
                <span>{{ session('success') }}</span>
            </div>
        @endif

        @if(session('warning'))
            <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-bold flex items-center space-x-2">
                <i class="fa-solid fa-triangle-exclamation"></i>
                <span>{{ session('warning') }}</span>
            </div>
        @endif

        <div class="overflow-x-auto">
            <table class="w-full text-left text-sm text-slate-600">
                <thead class="bg-slate-50 text-slate-700 font-bold text-xs uppercase border-b border-slate-200">
                    <tr>
                        <th class="py-3 px-4">Livreur</th>
                        <th class="py-3 px-4">Opérateur Mobile</th>
                        <th class="py-3 px-4">Numéro de Téléphone</th>
                        <th class="py-3 px-4">Montant Demandé</th>
                        <th class="py-3 px-4">Date de Demande</th>
                        <th class="py-3 px-4">Statut</th>
                        <th class="py-3 px-4 text-right">Actions</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                    @forelse($payoutRequests as $payout)
                        <tr class="hover:bg-slate-50/80 transition">
                            <td class="py-4 px-4 font-bold text-slate-900">
                                {{ $payout->courier->name ?? 'Livreur Inconnu' }}
                                <span class="block text-xs text-slate-400 font-normal">{{ $payout->courier->email ?? '' }}</span>
                            </td>
                            <td class="py-4 px-4">
                                <span class="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-xs font-extrabold">
                                    {{ $payout->provider }}
                                </span>
                            </td>
                            <td class="py-4 px-4 font-bold text-slate-800">
                                <i class="fa-solid fa-mobile-screen text-slate-400 mr-1"></i>
                                {{ $payout->phone_number }}
                            </td>
                            <td class="py-4 px-4 font-black text-emerald-600 text-base">
                                {{ number_format($payout->amount, 0, ',', ' ') }} FCFA
                            </td>
                            <td class="py-4 px-4 text-xs font-medium text-slate-500">
                                {{ $payout->created_at->format('d/m/Y à H:i') }}
                            </td>
                            <td class="py-4 px-4">
                                @if($payout->status === 'pending')
                                    <span class="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">En Attente</span>
                                @elseif($payout->status === 'approved')
                                    <span class="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">Virement Effectué</span>
                                @else
                                    <span class="px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">Rejeté</span>
                                @endif
                            </td>
                            <td class="py-4 px-4 text-right space-x-2">
                                @if($payout->status === 'pending')
                                    <form action="{{ route('admin.payouts.approve', $payout->id) }}" method="POST" class="inline-block">
                                        @csrf
                                        <button type="submit" onclick="return confirm('Confirmer l\'envoi du virement Mobile Money de {{ $payout->amount }} FCFA à {{ $payout->phone_number }} ({{ $payout->provider }}) ?')" 
                                            class="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 transition shadow-sm">
                                            <i class="fa-solid fa-check mr-1"></i> Valider Virement
                                        </button>
                                    </form>

                                    <button type="button" onclick="openRejectPayoutModal({{ $payout->id }})" 
                                        class="px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold text-xs hover:bg-rose-100 transition">
                                        Refuser
                                    </button>
                                @else
                                    <span class="text-xs text-slate-400 font-semibold italic">Traité</span>
                                @endif
                            </td>
                        </tr>
                    @empty
                        <tr>
                            <td colspan="7" class="py-12 text-center text-slate-400 font-medium">
                                Aucune demande de retrait Mobile Money pour le moment.
                            </td>
                        </tr>
                    @endforelse
                </tbody>
            </table>
        </div>

        <div class="pt-4">
            {{ $payoutRequests->links() }}
        </div>
    </div>

</div>

<!-- Rejection Modal -->
<div id="rejectPayoutModal" class="hidden fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
    <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full space-y-5">
        <h3 class="text-lg font-bold text-slate-900">Motif du Refus de Virement</h3>
        <p class="text-xs text-slate-500 font-medium">Le montant sera immédiatement recrédité sur le portefeuille du livreur.</p>

        <form id="rejectPayoutForm" method="POST" class="space-y-4">
            @csrf
            <textarea name="rejection_reason" required rows="3" 
                class="w-full p-3 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:border-rose-600 font-medium"
                placeholder="Exemple: Numéro Mobile Money erroné ou inactif. Merci de vérifier le numéro."></textarea>

            <div class="flex items-center justify-end space-x-3">
                <button type="button" onclick="document.getElementById('rejectPayoutModal').classList.add('hidden')"
                    class="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200">
                    Annuler
                </button>
                <button type="submit" 
                    class="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 shadow-sm">
                    Confirmer le Refus
                </button>
            </div>
        </form>
    </div>
</div>

<script>
    function openRejectPayoutModal(payoutId) {
        const form = document.getElementById('rejectPayoutForm');
        form.action = `/admin/payouts/${payoutId}/reject`;
        document.getElementById('rejectPayoutModal').classList.remove('hidden');
    }
</script>
@endsection
