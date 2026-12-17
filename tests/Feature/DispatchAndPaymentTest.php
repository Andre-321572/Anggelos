<?php

namespace Tests\Feature;

use App\Models\CourierProfile;
use App\Models\Delivery;
use App\Models\Payment;
use App\Models\User;
use App\Services\Payments\PaymentService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Parcours "comme une appli de VTC" : attribution aux livreurs proches du bon
 * véhicule, contact du destinataire révélé au ramassage, encaissement à
 * l'arrivée (espèces ou Mobile Money via PayGate) avant la remise par OTP.
 */
class DispatchAndPaymentTest extends TestCase
{
    use RefreshDatabase;

    // Grand Marché de Lomé
    private const PICKUP = [6.1264, 1.2163];

    private function courier(array $profile = [], array $user = []): User
    {
        $courier = User::factory()->create(array_merge(['role' => 'courier'], $user));

        CourierProfile::create(array_merge([
            'user_id' => $courier->id,
            'id_card_type' => 'CNI',
            'id_card_number' => 'CNI-' . $courier->id,
            'vehicle_type' => 'Motorcycle',
            'vehicle_plate' => 'TG-' . $courier->id,
            'vehicle_photo_path' => 'kyc/v.jpg',
            'status' => 'approved',
            'is_online' => true,
            'current_latitude' => 6.1270,
            'current_longitude' => 1.2170,
            'last_location_updated_at' => now(),
        ], $profile));

        return $courier;
    }

    private function delivery(array $attributes = []): Delivery
    {
        return Delivery::create(array_merge([
            'tracking_code' => 'ANG-DP-' . fake()->unique()->numberBetween(100, 999),
            'otp_code' => '4821',
            'client_id' => User::factory()->create(['role' => 'client'])->id,
            'pickup_address' => 'Grand Marché',
            'pickup_latitude' => self::PICKUP[0],
            'pickup_longitude' => self::PICKUP[1],
            'dropoff_address' => 'Tokoin',
            'dropoff_latitude' => 6.1550,
            'dropoff_longitude' => 1.2290,
            'recipient_name' => 'Ama',
            'recipient_phone' => '+22890112233',
            'vehicle_type' => 'Motorcycle',
            'delivery_fee' => 2000,
            'status' => 'pending',
        ], $attributes));
    }

    private function enablePayGate(): void
    {
        config(['services.paygate.auth_token' => 'test-token']);
    }

    // ---------------------------------------------------------------- Dispatch

    public function test_courier_only_sees_nearby_orders_for_his_vehicle(): void
    {
        $courier = $this->courier();
        $near = $this->delivery();
        $this->delivery(['pickup_latitude' => 6.2500, 'pickup_longitude' => 1.4000]); // ~25 km
        $this->delivery(['vehicle_type' => 'Car']);

        $response = $this->actingAs($courier, 'sanctum')
            ->getJson('/api/v1/courier/available-orders')
            ->assertOk();

        $this->assertSame([$near->id], array_column($response->json('deliveries'), 'id'));
        $response->assertJsonPath('deliveries.0.dropoff_address', 'Tokoin')
            ->assertJsonMissingPath('deliveries.0.recipient_phone')
            ->assertJsonMissingPath('deliveries.0.recipient_name');
        $this->assertLessThan(1, $response->json('deliveries.0.distance_to_pickup_km'));
    }

    public function test_offline_or_unlocated_courier_is_guided(): void
    {
        $this->delivery();

        $offline = $this->courier(['is_online' => false]);
        $this->actingAs($offline, 'sanctum')->getJson('/api/v1/courier/available-orders')
            ->assertOk()
            ->assertJsonCount(0, 'deliveries')
            ->assertJsonMissingPath('location_required');

        $unlocated = $this->courier(['last_location_updated_at' => now()->subHour()]);
        $this->actingAs($unlocated, 'sanctum')->getJson('/api/v1/courier/available-orders')
            ->assertOk()
            ->assertJsonCount(0, 'deliveries')
            ->assertJsonPath('location_required', true);
    }

    public function test_recipient_contact_is_revealed_once_parcel_is_picked_up(): void
    {
        Http::fake();
        $courier = $this->courier();
        $delivery = $this->delivery();

        $this->actingAs($courier, 'sanctum')->postJson("/api/v1/courier/deliveries/{$delivery->id}/accept")
            ->assertOk()
            ->assertJsonPath('delivery.dropoff_address', 'Tokoin')
            ->assertJsonMissingPath('delivery.recipient_phone');

        $this->actingAs($courier, 'sanctum')->getJson('/api/v1/courier/my-deliveries')
            ->assertJsonMissingPath('deliveries.0.recipient_phone');

        $this->actingAs($courier, 'sanctum')
            ->postJson("/api/v1/courier/deliveries/{$delivery->id}/update-status", ['status' => 'picked_up'])
            ->assertOk()
            ->assertJsonPath('delivery.recipient_phone', '+22890112233');

        $this->actingAs($courier, 'sanctum')->getJson('/api/v1/courier/my-deliveries')
            ->assertJsonPath('deliveries.0.recipient_name', 'Ama');
    }

    public function test_courier_cannot_accept_an_order_for_another_vehicle(): void
    {
        $courier = $this->courier();
        $delivery = $this->delivery(['vehicle_type' => 'Van']);

        $this->actingAs($courier, 'sanctum')->postJson("/api/v1/courier/deliveries/{$delivery->id}/accept")
            ->assertForbidden();

        $this->assertNull($delivery->fresh()->courier_id);
    }

    public function test_client_can_cancel_only_while_no_courier_has_accepted(): void
    {
        Http::fake();
        $waiting = $this->delivery();
        $client = User::find($waiting->client_id);

        $this->actingAs($client, 'sanctum')->postJson("/api/v1/client/deliveries/{$waiting->id}/cancel")
            ->assertOk()
            ->assertJsonPath('delivery.status', 'cancelled');

        $taken = $this->delivery(['client_id' => $client->id]);
        $courier = $this->courier();
        $this->actingAs($courier, 'sanctum')->postJson("/api/v1/courier/deliveries/{$taken->id}/accept")->assertOk();

        $this->actingAs($client, 'sanctum')->postJson("/api/v1/client/deliveries/{$taken->id}/cancel")
            ->assertStatus(400);

        $this->assertSame('accepted', $taken->fresh()->status);
        $this->assertSame($courier->id, $taken->fresh()->courier_id);
    }

    public function test_new_order_is_pushed_only_to_nearby_couriers_with_the_right_vehicle(): void
    {
        Http::fake();
        $this->courier([], ['expo_push_token' => 'ExponentPushToken[proche-moto]']);
        $this->courier(['current_latitude' => 6.2500, 'current_longitude' => 1.4000], ['expo_push_token' => 'ExponentPushToken[loin]']);
        $this->courier(['vehicle_type' => 'Car'], ['expo_push_token' => 'ExponentPushToken[voiture]']);
        $this->courier(['is_online' => false], ['expo_push_token' => 'ExponentPushToken[hors-ligne]']);

        $client = User::factory()->create(['role' => 'client']);
        $this->actingAs($client, 'sanctum')->postJson('/api/v1/client/deliveries', [
            'pickup_address' => 'Grand Marché',
            'pickup_latitude' => self::PICKUP[0],
            'pickup_longitude' => self::PICKUP[1],
            'dropoff_address' => 'Tokoin',
            'dropoff_latitude' => 6.1550,
            'dropoff_longitude' => 1.2290,
            'recipient_name' => 'Ama',
            'recipient_phone' => '+22890112233',
            'vehicle_type' => 'Motorcycle',
            'payment_method' => 'cash',
        ])->assertCreated()->assertJsonPath('delivery.vehicle_type', 'Motorcycle');

        Http::assertSentCount(1);
        Http::assertSent(fn (HttpRequest $request) => str_contains($request->url(), 'exp.host')
            && $request['to'] === ['ExponentPushToken[proche-moto]']);
    }

    // ---------------------------------------------------------------- Paiement

    public function test_mobile_money_cannot_be_chosen_until_paygate_is_configured(): void
    {
        $client = User::factory()->create(['role' => 'client']);
        $payload = [
            'pickup_address' => 'A', 'pickup_latitude' => 6.12, 'pickup_longitude' => 1.21,
            'dropoff_address' => 'B', 'dropoff_latitude' => 6.15, 'dropoff_longitude' => 1.23,
            'recipient_name' => 'Ama', 'recipient_phone' => '90112233',
        ];

        $this->actingAs($client, 'sanctum')->getJson('/api/v1/payment-methods')
            ->assertOk()
            ->assertJsonPath('methods.0.code', 'cash')
            ->assertJsonPath('methods.0.available', true)
            ->assertJsonPath('methods.1.available', false);

        $this->actingAs($client, 'sanctum')->postJson('/api/v1/client/deliveries', $payload + ['payment_method' => 'mixx'])
            ->assertStatus(422);

        $this->actingAs($client, 'sanctum')->postJson('/api/v1/client/deliveries', $payload + ['payment_method' => 'cash'])
            ->assertCreated()
            ->assertJsonPath('delivery.payment_status', 'unpaid');
    }

    public function test_cash_must_be_collected_before_otp_and_is_owed_by_the_courier(): void
    {
        Http::fake();
        $courier = $this->courier();
        $delivery = $this->delivery([
            'courier_id' => $courier->id,
            'status' => 'accepted',
            'payment_method' => 'cash',
        ]);
        $base = "/api/v1/courier/deliveries/{$delivery->id}";

        // Pas d'encaissement avant le ramassage
        $this->actingAs($courier, 'sanctum')->postJson("{$base}/payment/cash")->assertNotFound();

        $delivery->update(['status' => 'in_transit']);

        $this->actingAs($courier, 'sanctum')->postJson("{$base}/complete-otp", ['otp_code' => '4821'])
            ->assertStatus(422);

        $this->actingAs($courier, 'sanctum')->postJson("{$base}/payment/cash")
            ->assertOk()
            ->assertJsonPath('payment.payment_status', 'paid');

        $this->actingAs($courier, 'sanctum')->postJson("{$base}/payment/cash")->assertStatus(409);

        $this->actingAs($courier, 'sanctum')->postJson("{$base}/complete-otp", ['otp_code' => '4821'])
            ->assertOk();

        $profile = $courier->courierProfile()->first();
        $this->assertEquals(2000, (float) $profile->cash_on_hand); // espèces dues à la plateforme
        $this->assertEquals(1700, (float) $profile->balance);      // gains du livreur (85 %)
    }

    public function test_mobile_money_payment_through_paygate(): void
    {
        $this->enablePayGate();
        Http::fake([
            'paygateglobal.com/api/v1/pay' => Http::response(['tx_reference' => 9876, 'status' => 0]),
            'paygateglobal.com/api/v2/status' => Http::response(['status' => 0, 'tx_reference' => 9876, 'payment_reference' => 'MP123', 'amount' => 2000]),
            '*' => Http::response([]),
        ]);

        $courier = $this->courier();
        $delivery = $this->delivery(['courier_id' => $courier->id, 'status' => 'in_transit', 'payment_method' => 'mixx']);
        $base = "/api/v1/courier/deliveries/{$delivery->id}";

        $this->actingAs($courier, 'sanctum')
            ->postJson("{$base}/payment/mobile-money", ['method' => 'mixx', 'phone_number' => '+228 90 11 22 33'])
            ->assertCreated()
            ->assertJsonPath('payment.payment_status', 'pending');

        Http::assertSent(fn (HttpRequest $request) => str_ends_with($request->url(), '/api/v1/pay')
            && $request['auth_token'] === 'test-token'
            && $request['phone_number'] === '90112233'
            && $request['network'] === 'TMONEY'
            && $request['amount'] === 2000);

        // Pas de seconde demande tant que la première n'est pas réglée... ici PayGate confirme le paiement
        $this->actingAs($courier, 'sanctum')->getJson("{$base}/payment")
            ->assertOk()
            ->assertJsonPath('payment.payment_status', 'paid')
            ->assertJsonPath('payment.latest_attempt.payment_reference', 'MP123');

        $this->actingAs($courier, 'sanctum')->postJson("{$base}/complete-otp", ['otp_code' => '4821'])
            ->assertOk();

        $this->assertEquals(0, (float) $courier->courierProfile()->first()->cash_on_hand);
    }

    public function test_paygate_callback_is_verified_before_marking_paid(): void
    {
        $this->enablePayGate();
        Http::fake([
            'paygateglobal.com/api/v2/status' => Http::sequence()
                ->push(['status' => 2])                       // encore en attente
                ->push(['status' => 0, 'amount' => 2000]),    // payé
        ]);

        $delivery = $this->delivery(['status' => 'in_transit', 'payment_method' => 'moov', 'payment_status' => 'pending']);
        $payment = Payment::create([
            'delivery_id' => $delivery->id,
            'method' => 'moov',
            'phone_number' => '96112233',
            'amount' => 2000,
            'identifier' => 'ANG-TEST-CALLBACK',
            'status' => 'pending',
        ]);

        // Notification falsifiée : PayGate dit "en attente", rien ne change
        $this->postJson('/api/v1/payments/paygate/callback', ['identifier' => 'ANG-TEST-CALLBACK', 'status' => 0])
            ->assertOk();
        $this->assertSame('pending', $payment->fresh()->status);
        $this->assertSame('pending', $delivery->fresh()->payment_status);

        // Vraie confirmation
        $this->postJson('/api/v1/payments/paygate/callback', ['identifier' => 'ANG-TEST-CALLBACK'])->assertOk();
        $this->assertSame('paid', $payment->fresh()->status);
        $this->assertSame('paid', $delivery->fresh()->payment_status);
    }

    public function test_rejected_mobile_money_request_can_be_retried(): void
    {
        $this->enablePayGate();
        Http::fake([
            'paygateglobal.com/api/v1/pay' => Http::sequence()
                ->push(['status' => 4])
                ->push(['tx_reference' => 1, 'status' => 0]),
        ]);

        $courier = $this->courier();
        $delivery = $this->delivery(['courier_id' => $courier->id, 'status' => 'in_transit', 'payment_method' => 'moov']);
        $url = "/api/v1/courier/deliveries/{$delivery->id}/payment/mobile-money";

        $this->actingAs($courier, 'sanctum')->postJson($url, ['method' => 'moov', 'phone_number' => '96112233'])
            ->assertStatus(422);
        $this->assertSame('unpaid', $delivery->fresh()->payment_status);

        $this->actingAs($courier, 'sanctum')->postJson($url, ['method' => 'moov', 'phone_number' => '96112233'])
            ->assertCreated();
        $this->assertSame('pending', $delivery->fresh()->payment_status);
    }

    public function test_togolese_phone_numbers_are_normalized(): void
    {
        $this->assertSame('90112233', PaymentService::normalizeTogoPhone('+228 90 11 22 33'));
        $this->assertSame('96112233', PaymentService::normalizeTogoPhone('00228 96112233'));
        $this->assertSame('70112233', PaymentService::normalizeTogoPhone('70-11-22-33'));
        $this->assertNull(PaymentService::normalizeTogoPhone('12345'));
    }

    // ---------------------------------------------------------------- Inscription livreur

    public function test_courier_registration_requires_the_full_dossier(): void
    {
        Storage::fake('public');

        $base = [
            'name' => 'Koffi',
            'email' => 'koffi@anggelos.test',
            'phone' => '+22890990099',
            'password' => 'secret123',
            'id_card_type' => 'CNI',
            'id_card_number' => 'CNI-777',
            'id_card_recto' => UploadedFile::fake()->image('recto.jpg'),
            'id_card_verso' => UploadedFile::fake()->image('verso.jpg'),
            'vehicle_type' => 'Motorcycle',
            'vehicle_plate' => 'TG-7777-AB',
            'vehicle_photo' => UploadedFile::fake()->image('moto.jpg'),
        ];

        // Sans photo de plaque
        $this->postJson('/api/v1/register/courier', $base)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['vehicle_plate_photo']);

        // Vélo non proposé
        $this->postJson('/api/v1/register/courier', ['vehicle_type' => 'Bicycle'] + $base)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['vehicle_type']);

        $this->postJson('/api/v1/register/courier', $base + ['vehicle_plate_photo' => UploadedFile::fake()->image('plaque.jpg')])
            ->assertCreated()
            ->assertJsonPath('user.courier_profile.status', 'pending');
    }
}
