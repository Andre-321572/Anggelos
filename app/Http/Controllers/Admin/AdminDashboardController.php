<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\CourierProfile;
use App\Models\Delivery;
use App\Models\User;
use App\Notifications\AdminAlert;
use App\Services\DispatchService;
use App\Support\Vehicles;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class AdminDashboardController extends Controller
{
    public function showLoginForm()
    {
        if (Auth::check() && Auth::user()->isAdmin()) {
            return redirect()->route('admin.dashboard');
        }
        return view('admin.login');
    }

    public function login(Request $request)
    {
        $credentials = $request->validate([
            'email' => 'required|email',
            'password' => 'required',
        ]);

        if (Auth::attempt($credentials)) {
            $request->session()->regenerate();

            if (!Auth::user()->isAdmin()) {
                Auth::logout();
                return back()->withErrors(['email' => 'Accès réservé uniquement aux administrateurs.']);
            }

            return redirect()->route('admin.dashboard');
        }

        return back()->withErrors(['email' => 'Identifiants administrateur invalides.']);
    }

    public function logout(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        return redirect()->route('admin.login');
    }

    public function index()
    {
        $stats = [
            'total_deliveries' => Delivery::count(),
            'active_deliveries' => Delivery::whereIn('status', ['accepted', 'picked_up', 'in_transit'])->count(),
            'pending_couriers' => CourierProfile::where('status', 'pending')->count(),
            'approved_couriers' => CourierProfile::where('status', 'approved')->count(),
            'online_couriers' => CourierProfile::where('status', 'approved')->where('is_online', true)->count(),
            'total_revenue' => Delivery::where('status', 'delivered')->sum('delivery_fee'),
            'total_clients' => User::where('role', 'client')->count(),
            'new_clients_week' => User::where('role', 'client')->where('created_at', '>=', now()->subDays(7))->count(),
        ];

        $recentClients = User::where('role', 'client')
            ->withCount('clientDeliveries as deliveries_count')
            ->orderByDesc('created_at')
            ->take(6)
            ->get();

        $pendingCouriers = CourierProfile::where('status', 'pending')->with('user')->take(5)->get();
        $recentDeliveries = Delivery::with(['client', 'courier'])->orderBy('created_at', 'desc')->take(10)->get();
        $onlineCouriersLocations = CourierProfile::where('status', 'approved')
            ->where('is_online', true)
            ->whereNotNull('current_latitude')
            ->whereNotNull('current_longitude')
            ->with('user:id,name,phone')
            ->get();

        return view('admin.dashboard', compact('stats', 'pendingCouriers', 'recentDeliveries', 'onlineCouriersLocations', 'recentClients'));
    }

    public function couriers(Request $request)
    {
        $status = $request->get('status', 'all');

        // Note moyenne et nombre d'avis de chaque livreur (courses livrées notées)
        $rated = fn (string $aggregate) => Delivery::selectRaw($aggregate)
            ->whereColumn('deliveries.courier_id', 'courier_profiles.user_id')
            ->where('deliveries.status', 'delivered')
            ->whereNotNull('deliveries.rating');

        $query = CourierProfile::with('user')
            ->select('courier_profiles.*')
            ->addSelect([
                'rating_average' => $rated('AVG(rating)'),
                'rating_count' => $rated('COUNT(*)'),
            ]);

        if ($status !== 'all') {
            $query->where('status', $status);
        }

        $couriers = $query->orderBy('created_at', 'desc')->paginate(15);

        return view('admin.couriers', compact('couriers', 'status'));
    }

    public function showCourier($id)
    {
        $courier = CourierProfile::with('user')->findOrFail($id);

        $rating = Delivery::where('courier_id', $courier->user_id)
            ->where('status', 'delivered')
            ->whereNotNull('rating')
            ->selectRaw('AVG(rating) as average, COUNT(*) as total')
            ->first();

        // Dossier ouvert : l'alerte « nouveau livreur » correspondante est lue
        $url = route('admin.couriers.show', $courier->id, false);
        request()->user()?->unreadNotifications()
            ->where('type', AdminAlert::class)
            ->get()
            ->filter(fn ($notification) => ($notification->data['url'] ?? null) === $url)
            ->each->markAsRead();

        return view('admin.courier_detail', compact('courier', 'rating'));
    }

    public function approveCourier($id)
    {
        $courier = CourierProfile::with('user')->findOrFail($id);
        $courier->status = 'approved';
        $courier->rejection_reason = null;
        $courier->save();

        if ($courier->user) {
            $pushService = new \App\Services\PushNotificationService();
            $pushService->sendToUser(
                $courier->user,
                'Compte livreur validé',
                'Félicitations ! Vos documents KYC ont été approuvés par l\'administration. Vous pouvez passer en ligne.',
                ['type' => 'kyc_approved']
            );
        }

        return redirect()->route('admin.couriers')->with('success', 'Le livreur ' . $courier->user->name . ' a été APPROUVÉ avec succès !');
    }

    public function rejectCourier($id, Request $request)
    {
        $request->validate([
            'rejection_reason' => 'required|string|max:255',
        ]);

        $courier = CourierProfile::with('user')->findOrFail($id);
        $courier->status = 'rejected';
        $courier->rejection_reason = $request->rejection_reason;
        $courier->save();

        if ($courier->user) {
            $pushService = new \App\Services\PushNotificationService();
            $pushService->sendToUser(
                $courier->user,
                'Dossier à compléter',
                'Motif de refus : ' . $request->rejection_reason,
                ['type' => 'kyc_rejected', 'reason' => $request->rejection_reason]
            );
        }

        return redirect()->route('admin.couriers')->with('warning', 'Le compte du livreur ' . $courier->user->name . ' a été REJETÉ.');
    }

    public function deliveries(Request $request)
    {
        $status = $request->get('status', 'all');

        $query = Delivery::with(['client', 'courier']);

        if ($status !== 'all') {
            $query->where('status', $status);
        }

        $deliveries = $query->orderBy('created_at', 'desc')->paginate(15);

        return view('admin.deliveries', compact('deliveries', 'status'));
    }

    /**
     * Détail d'une course. En attente : quels livreurs la voient, et pourquoi
     * les autres ne la voient pas (véhicule, hors ligne, position, distance…).
     */
    public function showDelivery($id, DispatchService $dispatch)
    {
        $delivery = Delivery::with(['client', 'courier', 'logs' => fn ($q) => $q->orderBy('created_at')])->findOrFail($id);

        $diagnosis = $delivery->status === 'pending' ? $dispatch->diagnose($delivery) : collect();
        $radius = $dispatch->radiusKm();

        return view('admin.delivery_detail', compact('delivery', 'diagnosis', 'radius'));
    }

    public function finance(Request $request)
    {
        $stats = [
            'total_platform_revenue' => Delivery::where('status', 'delivered')->sum('platform_fee'),
            'total_courier_payouts' => \App\Models\PayoutRequest::where('status', 'approved')->sum('amount'),
            'pending_payouts_count' => \App\Models\PayoutRequest::where('status', 'pending')->count(),
            'pending_payouts_amount' => \App\Models\PayoutRequest::where('status', 'pending')->sum('amount'),
        ];

        $payoutRequests = \App\Models\PayoutRequest::with('courier')
            ->orderBy('created_at', 'desc')
            ->paginate(15);

        return view('admin.finance', compact('stats', 'payoutRequests'));
    }

    public function approvePayout($id)
    {
        $payout = \App\Models\PayoutRequest::with('courier')->findOrFail($id);

        if ($payout->status !== 'pending') {
            return back()->with('warning', 'Cette demande a déjà été traitée.');
        }

        $payout->status = 'approved';
        $payout->processed_at = now();
        $payout->save();

        if ($payout->courier) {
            $pushService = new \App\Services\PushNotificationService();
            $pushService->sendToUser(
                $payout->courier,
                'Virement Mobile Money effectué',
                "Votre demande de retrait de {$payout->amount} FCFA via {$payout->provider} ({$payout->phone_number}) a été validée.",
                ['type' => 'payout_approved', 'amount' => $payout->amount]
            );
        }

        return redirect()->route('admin.finance')->with('success', "Virement de {$payout->amount} FCFA validé pour {$payout->courier->name}.");
    }

    public function rejectPayout($id, Request $request)
    {
        $request->validate([
            'rejection_reason' => 'required|string|max:255',
        ]);

        $payout = \App\Models\PayoutRequest::with('courier.courierProfile')->findOrFail($id);

        if ($payout->status !== 'pending') {
            return back()->with('warning', 'Cette demande a déjà été traitée.');
        }

        $payout->status = 'rejected';
        $payout->rejection_reason = $request->rejection_reason;
        $payout->processed_at = now();
        $payout->save();

        // Recréditer le solde du livreur
        if ($payout->courier && $payout->courier->courierProfile) {
            $payout->courier->courierProfile->balance += $payout->amount;
            $payout->courier->courierProfile->save();
        }

        if ($payout->courier) {
            $pushService = new \App\Services\PushNotificationService();
            $pushService->sendToUser(
                $payout->courier,
                'Demande de retrait refusée',
                "Motif du refus : {$request->rejection_reason}. Le montant de {$payout->amount} FCFA a été recrédité sur votre solde.",
                ['type' => 'payout_rejected', 'amount' => $payout->amount]
            );
        }

        return redirect()->route('admin.finance')->with('warning', "La demande de retrait a été rejetée et le montant a été recrédité.");
    }

    public function agencies()
    {
        $agencies = \App\Models\Agency::withCount('couriers')->paginate(15);
        return view('admin.agencies', compact('agencies'));
    }

    public function storeAgency(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:agencies,email',
            'phone' => 'required|string|max:30',
            'address' => 'nullable|string|max:255',
            'commission_rate' => 'required|numeric|min:0|max:50',
        ]);

        \App\Models\Agency::create($validated);

        return redirect()->route('admin.agencies')->with('success', "L'agence partenaire {$validated['name']} a été créée avec succès !");
    }

    public function disputes()
    {
        $disputes = \App\Models\Dispute::with(['delivery', 'user'])->orderBy('created_at', 'desc')->paginate(15);
        return view('admin.disputes', compact('disputes'));
    }

    public function resolveDispute($id, Request $request)
    {
        $request->validate([
            'status' => 'required|in:resolved,dismissed',
            'resolution_notes' => 'required|string|max:500',
        ]);

        $dispute = \App\Models\Dispute::findOrFail($id);
        $dispute->status = $request->status;
        $dispute->resolution_notes = $request->resolution_notes;
        $dispute->save();

        return redirect()->route('admin.disputes')->with('success', "Litige #{$dispute->id} mis à jour avec le statut : {$request->status}");
    }

    public function merchants()
    {
        $merchants = \App\Models\MerchantApiKey::with('user')->orderBy('created_at', 'desc')->paginate(15);
        return view('admin.merchants', compact('merchants'));
    }

    public function toggleMerchantKey($id)
    {
        $merchantKey = \App\Models\MerchantApiKey::findOrFail($id);
        $merchantKey->is_active = !$merchantKey->is_active;
        $merchantKey->save();

        $statusStr = $merchantKey->is_active ? 'ACTIVÉE' : 'DÉSACTIVÉE';
        return redirect()->route('admin.merchants')->with('info', "La clé API '{$merchantKey->name}' est désormais {$statusStr}.");
    }

    public function pricingSettings()
    {
        // Un bloc par type de course : prix de base et prix au kilomètre, fixés par l'admin
        $vehicles = [];
        foreach (Vehicles::LABELS as $type => $label) {
            [$defaultBase, $defaultPerKm] = Vehicles::DEFAULT_RATES[$type];
            $baseKey = Vehicles::settingKey('base_fee', $type);
            $perKmKey = Vehicles::settingKey('per_km_rate', $type);

            $vehicles[$type] = [
                'label' => $label,
                'icon' => Vehicles::icon($type),
                'base_key' => $baseKey,
                'per_km_key' => $perKmKey,
                'base' => \App\Models\SystemSetting::get($baseKey, (string) $defaultBase),
                'per_km' => \App\Models\SystemSetting::get($perKmKey, (string) $defaultPerKm),
            ];
        }

        $settings = [
            'surge_multiplier' => \App\Models\SystemSetting::get('surge_multiplier', '1.20'),
            'dispatch_radius_km' => \App\Models\SystemSetting::get('dispatch_radius_km', (string) config('anggelos.dispatch_radius_km')),
        ];
        return view('admin.pricing', compact('settings', 'vehicles'));
    }

    public function updatePricingSettings(Request $request)
    {
        $rules = [
            'surge_multiplier' => 'required|numeric|min:1.0|max:3.0',
            'dispatch_radius_km' => 'nullable|numeric|min:1|max:50',
        ];
        foreach (array_keys(Vehicles::LABELS) as $type) {
            $rules[Vehicles::settingKey('base_fee', $type)] = 'required|numeric|min:0';
            $rules[Vehicles::settingKey('per_km_rate', $type)] = 'required|numeric|min:0';
        }

        $validated = $request->validate($rules);

        foreach ($validated as $k => $v) {
            if ($v !== null) {
                \App\Models\SystemSetting::set($k, $v);
            }
        }

        return redirect()->route('admin.pricing')->with('success', 'Grille tarifaire dynamique mise à jour avec succès !');
    }

    public function reports(Request $request)
    {
        $period = $request->get('period', '30_days');

        $query = Delivery::where('status', 'delivered');

        if ($period === '7_days') {
            $query->where('created_at', '>=', now()->subDays(7));
        } elseif ($period === '30_days') {
            $query->where('created_at', '>=', now()->subDays(30));
        }

        $totalVolume = (clone $query)->count();
        $totalTurnover = (clone $query)->sum('delivery_fee');
        $platformCommission = (clone $query)->sum('platform_fee');
        $courierEarnings = (clone $query)->sum('courier_earnings');
        $totalCodCollected = (clone $query)->where('cod_collected', true)->sum('cod_amount');

        return view('admin.reports', compact('period', 'totalVolume', 'totalTurnover', 'platformCommission', 'courierEarnings', 'totalCodCollected'));
    }

    public function exportReportsCsv()
    {
        $deliveries = Delivery::with(['client', 'courier'])->orderBy('created_at', 'desc')->get();
        $filename = "anggelos_rapport_livraisons_" . date('Y-m-d') . ".csv";

        $headers = [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => 'attachment; filename="' . $filename . '"',
        ];

        return response()->stream(function () use ($deliveries) {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, ['Code Suivi', 'Ref Marchand', 'Client', 'Livreur', 'Statut', 'Tarif FCFA', 'Commission 15%', 'Gains Livreur 85%', 'COD FCFA', 'Date']);

            foreach ($deliveries as $d) {
                fputcsv($handle, [
                    $d->tracking_code,
                    $d->merchant_reference ?? 'N/A',
                    $d->client ? $d->client->name : 'N/A',
                    $d->courier ? $d->courier->name : 'Non assigné',
                    strtoupper($d->status),
                    $d->delivery_fee,
                    $d->platform_fee,
                    $d->courier_earnings,
                    $d->cod_amount,
                    $d->created_at->format('Y-m-d H:i'),
                ]);
            }
            fclose($handle);
        }, 200, $headers);
    }
}
