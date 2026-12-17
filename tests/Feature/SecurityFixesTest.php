<?php

namespace Tests\Feature;

use App\Models\CourierProfile;
use App\Models\Delivery;
use App\Models\MerchantApiKey;
use App\Models\SystemSetting;
use App\Models\User;
use App\Services\PricingService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Non-régression des failles critiques : exposition de l'OTP, double crédit,
 * livraison sans OTP, fuite du profil livreur, lecture croisée via l'API
 * marchand, absence de limite de débit et majoration tarifaire permanente.
 */
class SecurityFixesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Http::fake(); // Aucune notification push ni webhook réel pendant les tests
    }

    private function approvedCourier(): User
    {
        $courier = User::factory()->create(['role' => 'courier']);

        CourierProfile::create([
            'user_id' => $courier->id,
            'id_card_type' => 'CNI',
            'id_card_number' => 'CNI-SECRET-999',
            'id_card_recto_path' => 'kyc/id_cards/recto/secret.jpg',
            'vehicle_type' => 'Motorcycle',
            'vehicle_plate' => 'TG-1234-AB',
            'vehicle_photo_path' => 'kyc/vehicles/photos/moto.jpg',
            'status' => 'approved',
            'balance' => 0,
            'mobile_money_provider' => 'Mixx by Yas',
            'mobile_money_number' => '+22890000000',
            // En ligne, localisé près du Grand Marché : reçoit les courses proches
            'is_online' => true,
            'current_latitude' => 6.1270,
            'current_longitude' => 1.2170,
            'last_location_updated_at' => now(),
        ]);

        return $courier;
    }

    private function delivery(User $client, array $attributes = []): Delivery
    {
        return Delivery::create(array_merge([
            'tracking_code' => 'ANG-SEC-' . fake()->unique()->numberBetween(100, 999),
            'otp_code' => '4821',
            'client_id' => $client->id,
            'pickup_address' => 'Grand Marché',
            'pickup_latitude' => 6.1264,
            'pickup_longitude' => 1.2163,
            'dropoff_address' => 'Lébéné',
            'dropoff_latitude' => 6.1550,
            'dropoff_longitude' => 1.2290,
            'recipient_name' => 'Ablavi',
            'recipient_phone' => '+22899887766',
            'delivery_fee' => 2000,
            'status' => 'pending',
        ], $attributes));
    }

    public function test_otp_is_hidden_from_couriers_but_visible_to_owner_client(): void
    {
        $courier = $this->approvedCourier();
        $client = User::factory()->create(['role' => 'client']);
        $delivery = $this->delivery($client);

        $this->actingAs($courier, 'sanctum')
            ->getJson('/api/v1/courier/available-orders')
            ->assertOk()
            ->assertJsonPath('deliveries.0.id', $delivery->id)
            ->assertJsonMissingPath('deliveries.0.otp_code');

        $this->actingAs($client, 'sanctum')
            ->getJson("/api/v1/client/deliveries/{$delivery->id}")
            ->assertOk()
            ->assertJsonPath('delivery.otp_code', '4821');

        $this->actingAs($client, 'sanctum')
            ->getJson('/api/v1/client/deliveries')
            ->assertOk()
            ->assertJsonPath('deliveries.0.otp_code', '4821');

        $created = $this->actingAs($client, 'sanctum')
            ->postJson('/api/v1/client/deliveries', [
                'pickup_address' => 'Point A',
                'pickup_latitude' => 6.1264,
                'pickup_longitude' => 1.2163,
                'dropoff_address' => 'Point B',
                'dropoff_latitude' => 6.1550,
                'dropoff_longitude' => 1.2290,
                'recipient_name' => 'Jane',
                'recipient_phone' => '+22899000000',
            ])
            ->assertCreated();

        $this->assertMatchesRegularExpression('/^\d{4}$/', $created->json('delivery.otp_code'));
    }

    public function test_otp_completion_credits_courier_only_once(): void
    {
        $courier = $this->approvedCourier();
        $delivery = $this->delivery(User::factory()->create(), [
            'courier_id' => $courier->id,
            'status' => 'in_transit',
        ]);
        $url = "/api/v1/courier/deliveries/{$delivery->id}/complete-otp";

        $this->actingAs($courier, 'sanctum')->postJson($url, ['otp_code' => '4821'])->assertOk();
        $this->actingAs($courier, 'sanctum')->postJson($url, ['otp_code' => '4821'])->assertStatus(409);

        // 85 % de 2 000 FCFA, crédités une seule fois
        $this->assertEquals(1700, (float) $courier->courierProfile()->first()->balance);
    }

    public function test_courier_cannot_mark_delivered_without_otp(): void
    {
        $courier = $this->approvedCourier();
        $delivery = $this->delivery(User::factory()->create(), [
            'courier_id' => $courier->id,
            'status' => 'in_transit',
        ]);

        $this->actingAs($courier, 'sanctum')
            ->postJson("/api/v1/courier/deliveries/{$delivery->id}/update-status", ['status' => 'delivered'])
            ->assertStatus(422);

        $this->assertSame('in_transit', $delivery->fresh()->status);
    }

    public function test_closed_delivery_cannot_be_reopened_and_credited_again(): void
    {
        $courier = $this->approvedCourier();
        $delivery = $this->delivery(User::factory()->create(), [
            'courier_id' => $courier->id,
            'status' => 'delivered',
        ]);

        $this->actingAs($courier, 'sanctum')
            ->postJson("/api/v1/courier/deliveries/{$delivery->id}/update-status", ['status' => 'picked_up'])
            ->assertStatus(409);

        $this->actingAs($courier, 'sanctum')
            ->postJson("/api/v1/courier/deliveries/{$delivery->id}/complete-otp", ['otp_code' => '4821'])
            ->assertStatus(409);

        $this->assertSame('delivered', $delivery->fresh()->status);
        $this->assertEquals(0, (float) $courier->courierProfile()->first()->balance);
    }

    public function test_delivery_without_otp_cannot_be_completed(): void
    {
        $courier = $this->approvedCourier();
        $delivery = $this->delivery(User::factory()->create(), [
            'courier_id' => $courier->id,
            'status' => 'in_transit',
            'otp_code' => null,
        ]);

        $this->actingAs($courier, 'sanctum')
            ->postJson("/api/v1/courier/deliveries/{$delivery->id}/complete-otp", ['otp_code' => '0000'])
            ->assertStatus(422);

        $this->assertSame('in_transit', $delivery->fresh()->status);
    }

    public function test_client_only_sees_public_courier_profile_fields(): void
    {
        $courier = $this->approvedCourier();
        $client = User::factory()->create(['role' => 'client']);
        $delivery = $this->delivery($client, ['courier_id' => $courier->id, 'status' => 'accepted']);

        $profiles = [
            $this->actingAs($client, 'sanctum')->getJson("/api/v1/client/deliveries/{$delivery->id}")
                ->assertOk()->json('delivery.courier.courier_profile'),
            $this->actingAs($client, 'sanctum')->getJson('/api/v1/client/deliveries')
                ->assertOk()->json('deliveries.0.courier.courier_profile'),
        ];

        foreach ($profiles as $profile) {
            $this->assertSame('TG-1234-AB', $profile['vehicle_plate']);
            foreach (['id_card_number', 'id_card_recto_path', 'balance', 'cash_on_hand', 'mobile_money_number'] as $private) {
                $this->assertArrayNotHasKey($private, $profile);
            }
        }
    }

    public function test_merchant_can_only_read_its_own_deliveries(): void
    {
        $this->delivery(User::factory()->create(), ['tracking_code' => 'ANG-VICT-123']);

        $merchant = User::factory()->create(['role' => 'client']);
        $key = MerchantApiKey::generateKey($merchant, 'Boutique test');
        $this->delivery($merchant, ['tracking_code' => 'ANG-OWN-456', 'merchant_reference' => 'CMD-42']);
        $headers = ['X-Api-Key' => $key->api_key];

        $this->getJson('/api/v1/merchant-api/deliveries/ANG-VICT-123', $headers)->assertNotFound();

        $this->getJson('/api/v1/merchant-api/deliveries/ANG-OWN-456', $headers)
            ->assertOk()
            ->assertJsonPath('data.tracking_code', 'ANG-OWN-456');

        $this->getJson('/api/v1/merchant-api/deliveries/CMD-42', $headers)
            ->assertOk()
            ->assertJsonPath('data.tracking_code', 'ANG-OWN-456');
    }

    public function test_otp_attempts_are_rate_limited(): void
    {
        $courier = $this->approvedCourier();
        $delivery = $this->delivery(User::factory()->create(), [
            'courier_id' => $courier->id,
            'status' => 'in_transit',
        ]);
        $url = "/api/v1/courier/deliveries/{$delivery->id}/complete-otp";

        for ($i = 0; $i < 5; $i++) {
            $this->actingAs($courier, 'sanctum')->postJson($url, ['otp_code' => '0000'])->assertStatus(422);
        }

        // Même le bon code est refusé une fois la limite atteinte
        $this->actingAs($courier, 'sanctum')->postJson($url, ['otp_code' => '4821'])->assertStatus(429);
        $this->assertSame('in_transit', $delivery->fresh()->status);
    }

    public function test_api_login_attempts_are_rate_limited(): void
    {
        User::factory()->create(['email' => 'cible@anggelos.test']);
        $payload = ['email' => 'cible@anggelos.test', 'password' => 'mauvais-mot-de-passe'];

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/login', $payload)->assertStatus(422);
        }

        $this->postJson('/api/v1/login', $payload)->assertStatus(429);
    }

    public function test_admin_login_attempts_are_rate_limited(): void
    {
        User::factory()->create(['email' => 'admin@anggelos.test', 'role' => 'admin']);
        $payload = ['email' => 'admin@anggelos.test', 'password' => 'mauvais-mot-de-passe'];

        for ($i = 0; $i < 5; $i++) {
            $this->post('/admin/login', $payload)->assertRedirect();
        }

        $this->post('/admin/login', $payload)->assertStatus(429);
    }

    public function test_surge_multiplier_only_applies_during_rush_hour(): void
    {
        SystemSetting::set('surge_multiplier', '1.50');
        $pricing = new PricingService();

        Carbon::setTestNow(Carbon::create(2026, 12, 17, 12, 0)); // midi
        $offPeak = $pricing->calculate(6.13, 1.21, 6.20, 1.30);

        Carbon::setTestNow(Carbon::create(2026, 12, 17, 8, 0)); // 8h, heure de pointe
        $rush = $pricing->calculate(6.13, 1.21, 6.20, 1.30);

        Carbon::setTestNow();

        $this->assertEquals(1.0, $offPeak['breakdown']['surge_multiplier']);
        $this->assertEquals(1.5, $rush['breakdown']['surge_multiplier']);
        $this->assertGreaterThan($offPeak['total_fee'], $rush['total_fee']);
    }
}
