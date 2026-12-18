@extends('admin.layout')

@section('title', 'Alertes')

@section('content')
<div class="space-y-6">

    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
            <h1 class="text-2xl font-extrabold text-blue-900">Alertes</h1>
            <p class="text-slate-500 text-sm font-medium">Nouveaux clients inscrits et nouveaux livreurs à valider.</p>
        </div>
        <form action="{{ route('admin.notifications.read_all') }}" method="POST">
            @csrf
            <button type="submit" class="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 text-sm font-bold text-slate-700 hover:text-blue-700 hover:border-blue-200 transition shadow-sm">
                <i class="fa-solid fa-check-double text-blue-600"></i>
                <span>Tout marquer comme lu</span>
            </button>
        </form>
    </div>

    <div class="bg-white border border-slate-200 shadow-sm overflow-hidden">
        @if($notifications->isEmpty())
            <div class="p-12 text-center text-slate-500 space-y-3 bg-slate-50">
                <i class="fa-solid fa-bell-slash text-4xl text-slate-400"></i>
                <p class="text-sm font-medium">Aucune alerte pour le moment.</p>
            </div>
        @else
            <div class="divide-y divide-slate-100">
                @foreach($notifications as $notification)
                    @php $alert = \App\Http\Controllers\Admin\NotificationController::present($notification); @endphp
                    <a href="{{ $alert['url'] }}" class="flex items-center gap-4 px-6 py-4 hover:bg-slate-50 transition {{ $alert['read'] ? '' : 'bg-blue-50/60' }}">
                        <div class="w-10 h-10 rounded-full flex items-center justify-center shrink-0 {{ $alert['kind'] === 'client' ? 'bg-sky-50 text-sky-600' : 'bg-amber-50 text-amber-600' }}">
                            <i class="fa-solid {{ $alert['icon'] }}"></i>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="text-sm font-bold text-slate-900">{{ $alert['title'] }}</p>
                            <p class="text-sm text-slate-600 truncate">{{ $alert['message'] }}</p>
                        </div>
                        <div class="text-right shrink-0">
                            <p class="text-xs text-slate-500">{{ $notification->created_at?->format('d/m/Y H:i') }}</p>
                            <p class="text-[11px] text-slate-400">{{ $alert['ago'] }}</p>
                        </div>
                        @unless($alert['read'])
                            <span class="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0" title="Non lue"></span>
                        @endunless
                    </a>
                @endforeach
            </div>
            <div class="p-4 border-t border-slate-100 bg-slate-50">
                {{ $notifications->links() }}
            </div>
        @endif
    </div>

</div>
@endsection
