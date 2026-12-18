<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Notifications\AdminAlert;
use Illuminate\Http\Request;

/**
 * Clients inscrits depuis l'application : liste, recherche, fiche et suspension.
 */
class ClientController extends Controller
{
    private const PERIODS = ['all', 'today', 'week', 'month'];

    public function index(Request $request)
    {
        $search = trim((string) $request->get('q', ''));
        $period = in_array($request->get('period'), self::PERIODS, true) ? $request->get('period') : 'all';
        $status = in_array($request->get('status'), ['active', 'suspended'], true) ? $request->get('status') : 'all';

        $query = $this->withActivity(User::where('role', 'client'));

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $like = '%' . str_replace(['%', '_'], ['\%', '\_'], $search) . '%';
                $q->where('name', 'like', $like)
                    ->orWhere('phone', 'like', $like)
                    ->orWhere('email', 'like', $like);
            });
        }

        match ($period) {
            'today' => $query->where('created_at', '>=', now()->startOfDay()),
            'week' => $query->where('created_at', '>=', now()->subDays(7)),
            'month' => $query->where('created_at', '>=', now()->subDays(30)),
            default => null,
        };

        if ($status !== 'all') {
            $query->where('is_active', $status === 'active');
        }

        $clients = $query->orderByDesc('created_at')->paginate(20)->withQueryString();

        $stats = [
            'total' => User::where('role', 'client')->count(),
            'today' => User::where('role', 'client')->where('created_at', '>=', now()->startOfDay())->count(),
            'week' => User::where('role', 'client')->where('created_at', '>=', now()->subDays(7))->count(),
            'ordering' => User::where('role', 'client')->whereHas('clientDeliveries')->count(),
        ];

        // La liste a été consultée : les alertes « nouveau client » sont lues
        $this->markClientAlertsRead($request->user(), fn (array $data) => ($data['kind'] ?? null) === 'client');

        return view('admin.clients', compact('clients', 'stats', 'search', 'period', 'status'));
    }

    public function show(Request $request, $id)
    {
        $client = $this->withActivity(User::where('role', 'client'))->findOrFail($id);

        $deliveries = $client->clientDeliveries()
            ->with('courier:id,name,phone')
            ->orderByDesc('created_at')
            ->paginate(15);

        // Fiche ouverte (depuis une alerte ou la liste) : son alerte est lue
        $url = route('admin.clients.show', $client->id, false);
        $this->markClientAlertsRead($request->user(), fn (array $data) => ($data['url'] ?? null) === $url);

        return view('admin.client_detail', compact('client', 'deliveries'));
    }

    /**
     * Suspendre (déconnexion immédiate de l'application) ou réactiver un client.
     */
    public function toggle($id)
    {
        $client = User::where('role', 'client')->findOrFail($id);
        $client->is_active = !$client->is_active;
        $client->save();

        if (!$client->is_active) {
            $client->tokens()->delete();
        }

        return back()->with('success', $client->is_active
            ? "Le compte de {$client->name} est réactivé."
            : "Le compte de {$client->name} est suspendu : il est déconnecté de l'application.");
    }

    private function markClientAlertsRead(User $admin, callable $matches): void
    {
        $admin->unreadNotifications()
            ->where('type', AdminAlert::class)
            ->get()
            ->filter(fn ($notification) => $matches((array) $notification->data))
            ->each->markAsRead();
    }

    private function withActivity($query)
    {
        return $query
            ->withCount([
                'clientDeliveries as deliveries_count',
                'clientDeliveries as delivered_count' => fn ($q) => $q->where('status', 'delivered'),
                'clientDeliveries as active_count' => fn ($q) => $q->whereIn('status', ['pending', 'accepted', 'picked_up', 'in_transit']),
            ])
            ->withSum(['clientDeliveries as spent' => fn ($q) => $q->where('status', 'delivered')], 'delivery_fee')
            ->withMax('clientDeliveries as last_delivery_at', 'created_at');
    }
}
