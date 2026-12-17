<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Payments\PaymentService;
use Illuminate\Http\Request;

class PaymentController extends Controller
{
    /**
     * Moyens de paiement proposés dans l'application (Mobile Money visible
     * seulement une fois PayGate configuré).
     */
    public function methods(PaymentService $payments)
    {
        return response()->json([
            'methods' => $payments->availableMethods(),
        ]);
    }

    /**
     * Notification de paiement envoyée par PayGate Global. Son contenu sert
     * uniquement à retrouver la transaction : l'état est revérifié auprès de PayGate.
     */
    public function paygateCallback(Request $request, PaymentService $payments)
    {
        $payments->handleCallback($request->all());

        return response()->json(['received' => true]);
    }
}
