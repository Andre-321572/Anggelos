<?php

namespace Tests\Feature;

use App\Models\CourierProfile;
use App\Models\Delivery;
use App\Models\SystemSetting;
use App\Models\User;
use App\Services\PricingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Déménagements et disponibilité des livreurs :
 * - un déménagement n'est proposé qu'aux déménageurs, mais à tous ceux de la ville ;
 * - un livreur qui a une course en cours ne reçoit plus rien jusqu'à la livraison ;
 * - les alertes sonnent sur le canal Android « courses » ;
 * - un téléphone n'est lié qu'à un compte, et plus à aucun après déconnexion.
 */
class MovingAndAvailabilityTest extends TestCase
{
    use RefreshDatabase;

    // Grand Marché de Lomé
    private const PICKUP = [6.1264, 1.2163];
    // ~25 km du Grand Marché
    private const FAR = [6.2500, 1.4000];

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
            'tracking_code' => 'ANG-MV-' . fake()->unique()->numberBetween(100, 999),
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

    private function orderPayload(array $overrides = []): array
    {
        return array_merge([
            'pickup_address' => 'Bè, Lomé',
            'pickup_latitude' => self::PICKUP[0],
            'pickup_longitude' => self::PICKUP[1],
            'dropoff_address' => 'Agoè, Lomé',
            'dropoff_latitude' => 6.1550,
            'dropoff_longitude' => 1.2290,
            'recipient_name' => 'Kofi',
            'recipient_phone' => '+22890112233',
            'payment_method' => 'cash',
        ], $overrides);
    }

    // ------------------------------------------------------------ Déménagement

    public function test_client_can_order_a_move_and_only_movers_are_alerted_citywide(): void
    {
        Http::fake();

        // Déménageur loin et sans position récente : prévenu quand même
        $this->courier([
            'vehicle_type' => 'Truck',
            'current_latitude' => self::FAR[0],
            'current_longitude' => self::FAR[1],
            'last_location_updated_at' => now()->subDay(),
        ], ['expo_push_token' => 'ExponentPushToken[demenageur-loin]']);
        // Moto juste à côté : pas concernée par un déménagement
        $this->courier([], ['expo_push_token' => 'ExponentPushToken[moto-proche]']);
        // Déménageur hors ligne : pas prévenu
        $this->courier(['vehicle_type' => 'Truck', 'is_online' => false], ['expo_push_token' => 'ExponentPushToken[demenageur-hors-ligne]']);

        $client = User::factory()->create(['role' => 'client']);
        $this->actingAs($client, 'sanctum')
            ->postJson('/api/v1/client/deliveries', $this->orderPayload(['vehicle_type' => 'Truck']))
            ->assertCreated()
            ->assertJsonPath('delivery.vehicle_type', 'Truck');

        Http::assertSentCount(1);
        Http::assertSent(fn (HttpRequest $request) => str_contains($request->url(), 'exp.host')
            && $request['to'] === ['ExponentPushToken[demenageur-loin]']
            && $request['channelId'] === 'courses'
            && $request['title'] === 'Nouveau déménagement');
    }

    public function test_mover_sees_moves_anywhere_in_town_but_nothing_else(): void
    {
        $mover = $this->courier([
            'vehicle_type' => 'Truck',
            'current_latitude' => null,
            'current_longitude' => null,
            'last_location_updated_at' => null,
        ]);
        $farMove = $this->delivery(['vehicle_type' => 'Truck', 'pickup_latitude' => self::FAR[0], 'pickup_longitude' => self::FAR[1]]);
        $this->delivery(); // course moto

        $response = $this->actingAs($mover, 'sanctum')
            ->getJson('/api/v1/courier/available-orders')
            ->assertOk()
            ->assertJsonMissingPath('location_required')
            ->assertJsonPath('radius_km', null);

        $this->assertSame([$farMove->id], array_column($response->json('deliveries'), 'id'));
    }

    public function test_moto_courier_cannot_take_a_move(): void
    {
        $moto = $this->courier();
        $move = $this->delivery(['vehicle_type' => 'Truck']);

        $this->actingAs($moto, 'sanctum')
            ->postJson("/api/v1/courier/deliveries/{$move->id}/accept")
            ->assertForbidden();

        $this->assertNull($move->fresh()->courier_id);
    }

    public function test_unknown_vehicle_type_is_refused(): void
    {
        $client = User::factory()->create(['role' => 'client']);

        $this->actingAs($client, 'sanctum')
            ->postJson('/api/v1/client/deliveries/estimate-price', $this->orderPayload(['vehicle_type' => 'Bicycle']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('vehicle_type');
    }

    public function test_move_price_follows_the_admin_rates(): void
    {
        SystemSetting::set('base_fee_truck', 0);
        SystemSetting::set('per_km_rate_truck', 500);
        SystemSetting::set('surge_multiplier', 1.0);

        $estimate = (new PricingService())->calculate(6.1264, 1.2163, 6.1550, 1.2290, 1.0, 'Truck');

        // Prix de base à 0 respecté : seul le kilométrage compte
        $this->assertSame(0.0, $estimate['breakdown']['base_fee']);
        $this->assertEquals(round($estimate['distance_km'] * 500 / 50) * 50, $estimate['total_fee']);
    }

    // ------------------------------------------------- Une course à la fois

    public function test_busy_courier_receives_nothing_until_delivery_is_done(): void
    {
        $courier = $this->courier();
        $this->delivery(['courier_id' => $courier->id, 'status' => 'picked_up']);
        $other = $this->delivery();

        $this->actingAs($courier, 'sanctum')
            ->getJson('/api/v1/courier/available-orders')
            ->assertOk()
            ->assertJsonPath('busy', true)
            ->assertJsonCount(0, 'deliveries');

        $this->actingAs($courier, 'sanctum')
            ->postJson("/api/v1/courier/deliveries/{$other->id}/accept")
            ->assertStatus(409);

        $this->assertNull($other->fresh()->courier_id);
    }

    public function test_courier_is_available_again_once_delivered(): void
    {
        $courier = $this->courier();
        $this->delivery(['courier_id' => $courier->id, 'status' => 'delivered']);
        $next = $this->delivery();

        $this->actingAs($courier, 'sanctum')
            ->getJson('/api/v1/courier/available-orders')
            ->assertOk()
            ->assertJsonMissingPath('busy')
            ->assertJsonPath('deliveries.0.id', $next->id);

        $this->actingAs($courier, 'sanctum')
            ->postJson("/api/v1/courier/deliveries/{$next->id}/accept")
            ->assertOk();
    }

    public function test_busy_courier_is_not_alerted_of_new_orders(): void
    {
        Http::fake();
        $busy = $this->courier([], ['expo_push_token' => 'ExponentPushToken[occupe]']);
        $this->delivery(['courier_id' => $busy->id, 'status' => 'accepted']);
        $this->courier([], ['expo_push_token' => 'ExponentPushToken[libre]']);

        $client = User::factory()->create(['role' => 'client']);
        $this->actingAs($client, 'sanctum')
            ->postJson('/api/v1/client/deliveries', $this->orderPayload(['vehicle_type' => 'Motorcycle']))
            ->assertCreated();

        Http::assertSent(fn (HttpRequest $request) => $request['to'] === ['ExponentPushToken[libre]']);
    }

    // ------------------------------------------------- Téléphone et compte

    public function test_a_phone_receives_alerts_for_one_account_only(): void
    {
        $first = User::factory()->create(['expo_push_token' => 'ExponentPushToken[telephone]']);
        $second = User::factory()->create();

        $this->actingAs($second, 'sanctum')
            ->postJson('/api/v1/user/push-token', ['push_token' => 'ExponentPushToken[telephone]'])
            ->assertOk();

        $this->assertNull($first->fresh()->expo_push_token);
        $this->assertSame('ExponentPushToken[telephone]', $second->fresh()->expo_push_token);
    }

    public function test_logout_stops_alerts_on_the_phone(): void
    {
        $user = User::factory()->create(['expo_push_token' => 'ExponentPushToken[telephone]']);
        $token = $user->createToken('mobile')->plainTextToken;

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/logout')
            ->assertOk();

        $this->assertNull($user->fresh()->expo_push_token);
    }
}
