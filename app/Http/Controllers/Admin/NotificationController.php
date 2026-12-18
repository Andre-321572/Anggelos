<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;

/**
 * Alertes de l'administration : cloche, page de liste et actualisation
 * automatique (toutes les 30 s) des pages ouvertes.
 */
class NotificationController extends Controller
{
    public function index(Request $request)
    {
        $notifications = $request->user()->notifications()->paginate(25);

        return view('admin.notifications', compact('notifications'));
    }

    /**
     * Nombre d'alertes non lues et les dernières, pour la cloche.
     */
    public function feed(Request $request)
    {
        $user = $request->user();

        return response()->json([
            'unread' => $user->unreadNotifications()->count(),
            'unread_clients' => $user->unreadNotifications()->where('data', 'like', '%"kind":"client"%')->count(),
            'items' => $user->notifications()->take(8)->get()->map(fn (DatabaseNotification $n) => self::present($n))->values(),
        ]);
    }

    /**
     * Ouvrir une alerte : elle est marquée lue, puis la page concernée s'affiche.
     */
    public function open(Request $request, string $id)
    {
        $notification = $request->user()->notifications()->whereKey($id)->firstOrFail();
        $notification->markAsRead();

        $url = (string) ($notification->data['url'] ?? '');

        // Seulement une adresse de l'administration de ce site
        return str_starts_with($url, '/admin/') ? redirect($url) : redirect()->route('admin.notifications');
    }

    public function readAll(Request $request)
    {
        $request->user()->unreadNotifications()->update(['read_at' => now()]);

        return back()->with('success', 'Toutes les alertes sont marquées comme lues.');
    }

    public static function present(DatabaseNotification $notification): array
    {
        return [
            'id' => $notification->id,
            'kind' => $notification->data['kind'] ?? null,
            'title' => $notification->data['title'] ?? 'Alerte',
            'message' => $notification->data['message'] ?? '',
            'icon' => $notification->data['icon'] ?? 'fa-bell',
            'url' => route('admin.notifications.open', $notification->id),
            'read' => $notification->read_at !== null,
            'ago' => $notification->created_at?->locale('fr')->diffForHumans(),
        ];
    }
}
