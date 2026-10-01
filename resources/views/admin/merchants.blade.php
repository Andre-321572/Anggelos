@extends('admin.layout')

@section('title', 'Gestion des Marchands & Clés API')

@section('content')
<div class="space-y-6">

    <!-- Header -->
    <div>
        <h1 class="text-2xl font-extrabold text-blue-900">Espace Marchands & Clés API E-Commerce</h1>
        <p class="text-slate-500 text-sm font-medium">Administration des boutiques en ligne intégrées à Anggelos Ship, clés API et webhooks.</p>
    </div>

    <!-- Merchants Table -->
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        @if($merchants->isEmpty())
            <div class="p-12 text-center text-slate-500 space-y-3 bg-slate-50">
                <i class="fa-solid fa-code text-4xl text-slate-400"></i>
                <p class="text-sm font-medium">Aucune clé API marchand générée pour le moment.</p>
            </div>
        @else
            <div class="overflow-x-auto">
                <table class="w-full text-left text-sm text-slate-700">
                    <thead class="bg-slate-50 text-xs uppercase font-bold text-slate-500 border-b border-slate-200">
                        <tr>
                            <th class="px-6 py-4">Boutique / Application</th>
                            <th class="px-6 py-4">Compte Utilisateur</th>
                            <th class="px-6 py-4">Clé API (Token Live)</th>
                            <th class="px-6 py-4">URL du Webhook</th>
                            <th class="px-6 py-4 text-right">Statut & Action</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                        @foreach($merchants as $merchant)
                            <tr class="hover:bg-blue-50/50 transition">
                                <td class="px-6 py-4">
                                    <div class="flex items-center space-x-3">
                                        <div class="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-sm">
                                            <i class="fa-solid fa-store"></i>
                                        </div>
                                        <div>
                                            <p class="font-bold text-slate-900">{{ $merchant->name }}</p>
                                            <p class="text-xs text-slate-500">Créé le {{ $merchant->created_at->format('d/m/Y') }}</p>
                                        </div>
                                    </div>
                                </td>
                                <td class="px-6 py-4">
                                    <p class="font-bold text-slate-800">{{ $merchant->user->name ?? 'N/A' }}</p>
                                    <p class="text-xs text-slate-500 font-mono">{{ $merchant->user->email ?? '' }}</p>
                                </td>
                                <td class="px-6 py-4 font-mono text-xs">
                                    <span class="bg-slate-100 text-slate-800 px-2.5 py-1 rounded border border-slate-200 font-bold">
                                        {{ substr($merchant->api_key, 0, 16) }}...
                                    </span>
                                </td>
                                <td class="px-6 py-4 text-xs font-mono max-w-xs truncate">
                                    @if($merchant->webhook_url)
                                        <span class="text-emerald-700 font-semibold" title="{{ $merchant->webhook_url }}">
                                            {{ $merchant->webhook_url }}
                                        </span>
                                    @else
                                        <span class="text-slate-400 italic">Non configurée</span>
                                    @endif
                                </td>
                                <td class="px-6 py-4 text-right">
                                    <form action="{{ route('admin.merchants.toggle', $merchant->id) }}" method="POST" class="inline">
                                        @csrf
                                        @if($merchant->is_active)
                                            <button type="submit" class="bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-bold px-3 py-1.5 rounded-lg border border-emerald-300 transition">
                                                ✓ Active (Désactiver)
                                            </button>
                                        @else
                                            <button type="submit" class="bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs font-bold px-3 py-1.5 rounded-lg border border-rose-300 transition">
                                                ✕ Inactive (Activer)
                                            </button>
                                        @endif
                                    </form>
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
            <div class="p-4 border-t border-slate-100 bg-slate-50">
                {{ $merchants->links() }}
            </div>
        @endif
    </div>

</div>
@endsection
