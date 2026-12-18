<?php

namespace Tests\Feature;

use App\Models\CourierProfile;
use App\Models\Delivery;
use App\Models\User;
use App\Services\DispatchService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Suivi en direct : temps d'arrivée du livreur pour le client, envoi de
 * position plus fréquent en course, livreur maintenu en ligne pendant la course.
 */
class LiveTrackingTest extends TestCase
{
    use RefreshDatabase;

    private const PICKUP = [6.1264, 1.2163];
    private const DROPOFF = [6.1550, 1.2290];

    private function courier(array $profile = []): User
    {
        $user = User::factory()->create(['role' => 'courier', 'phone' => '+22890000001']);
        CourierProfile::create(array_merge([
            'user_id' => $user->id,
            'status' => 'approved',
            'vehicle_type' => 'Motorcycle',
            'vehicle_photo_path' => 'kyc/vehicles/moto.jpg',
            'is_online' => true,
            'balance' => 0,
            'cash_on_hand' => 0,
        ], $profile));

        return $user;
    }

    private function delivery(User $client, ?User $courier, string $status): Delivery
    {
        return Delivery::create([
            'tracking_code' => 'ANG-' . strtoupper(substr(md5(uniqid('', true)), 0, 8)),
            'otp_code' => '4821',
            'client_id' => $client->id,
            'courier_id' => $courier?->id,
            'pickup_address' => 'Grand Marché',
            'pickup_latitude' => self::PICKUP[0],
            'pickup_longitude' => self::PICKUP[1],
            'dropoff_address' => 'Lébéné',
            'dropoff_latitude' => self::DROPOFF[0],
            'dropoff_longitude' => self::DROPOFF[1],
            'recipient_name' => 'Koffi Mensah',
            'recipient_phone' => '+22890112233',
            'vehicle_type' => 'Motorcycle',
            'delivery_fee' => 2000,
            'status' => $status,
        ]);
    }

    private function expectedMinutes(float $lat, float $lng, array $target, float $speed = 25): array
    {
        $road = DispatchService::distanceKm($lat, $lng, $target[0], $target[1]) * 1.3;

        return [round($road, 1), max(1, (int) ceil($road / $speed * 60))];
    }

    public function test_client_sees_time_until_the_courier_reaches_the_pickup(): void
    {
        $client = User::factory()->create(['role' => 'client']);
        $courier = $this->courier([
            'current_latitude' => 6.1444,
            'current_longitude' => 1.2163,
            'last_location_updated_at' => now()->subSeconds(20),
        ]);
        $delivery = $this->delivery($client, $courier, 'accepted');
        [$km, $minutes] = $this->expectedMinutes(6.1444, 1.2163, self::PICKUP);

        $this->actingAs($client, 'sanctum')
            ->getJson("/api/v1/client/deliveries/{$delivery->id}")
            ->assertOk()
            ->assertJsonPath('courier_eta.target', 'pickup')
            ->assertJsonPath('courier_eta.available', true)
            ->assertJsonPath('courier_eta.arrived', false)
            ->assertJsonPath('courier_eta.stale', false)
            ->assertJsonPath('courier_eta.distance_km', $km)
            ->assertJsonPath('courier_eta.minutes', $minutes)
            ->assertJsonPath('delivery.courier.courier_profile.current_latitude', 6.1444);

        $this->assertGreaterThan(5, $minutes);
    }

    public function test_after_pickup_the_time_is_counted_to_the_recipient(): void
    {
        $client = User::factory()->create(['role' => 'client']);
        $courier = $this->courier([
            'current_latitude' => self::PICKUP[0],
            'current_longitude' => self::PICKUP[1],
            'last_location_updated_at' => now(),
        ]);
        $delivery = $this->delivery($client, $courier, 'in_transit');
        [$km, $minutes] = $this->expectedMinutes(self::PICKUP[0], self::PICKUP[1], self::DROPOFF);

        $this->actingAs($client, 'sanctum')
            ->getJson("/api/v1/client/deliveries/{$delivery->id}")
            ->assertJsonPath('courier_eta.target', 'dropoff')
            ->assertJsonPath('courier_eta.available', true)
            ->assertJsonPath('courier_eta.distance_km', $km)
            ->assertJsonPath('courier_eta.minutes', $minutes);
    }

    public function test_courier_close_to_the_target_is_shown_as_arrived(): void
    {
        $client = User::factory()->create(['role' => 'client']);
        $courier = $this->courier([
            'current_latitude' => self::PICKUP[0] + 0.0005, // ~55 m
            'current_longitude' => self::PICKUP[1],
            'last_location_updated_at' => now()->subMinutes(5),
        ]);
        $delivery = $this->delivery($client, $courier, 'accepted');

        $this->actingAs($client, 'sanctum')
            ->getJson("/api/v1/client/deliveries/{$delivery->id}")
            ->assertJsonPath('courier_eta.arrived', true)
            ->assertJsonPath('courier_eta.minutes', 0)
            ->assertJsonPath('courier_eta.stale', true);
    }

    public function test_no_time_without_a_courier_or_a_position(): void
    {
        $client = User::factory()->create(['role' => 'client']);
        $pending = $this->delivery($client, null, 'pending');
        $courier = $this->courier();
        $accepted = $this->delivery($client, $courier, 'accepted');
        $delivered = $this->delivery($client, $courier, 'delivered');

        $this->actingAs($client, 'sanctum')->getJson("/api/v1/client/deliveries/{$pending->id}")
            ->assertJsonPath('courier_eta', null);
        $this->actingAs($client, 'sanctum')->getJson("/api/v1/client/deliveries/{$accepted->id}")
            ->assertJsonPath('courier_eta.available', false)
            ->assertJsonPath('courier_eta.target', 'pickup');
        $this->actingAs($client, 'sanctum')->getJson("/api/v1/client/deliveries/{$delivered->id}")
            ->assertJsonPath('courier_eta', null);
    }

    public function test_location_updates_tell_the_app_when_a_delivery_is_in_progress(): void
    {
        $client = User::factory()->create(['role' => 'client']);
        $courier = $this->courier();

        $this->actingAs($courier, 'sanctum')
            ->postJson('/api/v1/courier/update-location', ['latitude' => 6.13, 'longitude' => 1.22])
            ->assertOk()
            ->assertJsonPath('in_delivery', false);

        $this->delivery($client, $courier, 'picked_up');

        $this->actingAs($courier, 'sanctum')
            ->postJson('/api/v1/courier/update-location', ['latitude' => 6.14, 'longitude' => 1.22])
            ->assertOk()
            ->assertJsonPath('in_delivery', true);
    }

    public function test_a_courier_on_a_delivery_stays_online(): void
    {
        $client = User::factory()->create(['role' => 'client']);
        $courier = $this->courier(['is_online' => true]);
        $delivery = $this->delivery($client, $courier, 'accepted');

        $this->actingAs($courier, 'sanctum')
            ->postJson('/api/v1/courier/toggle-online')
            ->assertStatus(409)
            ->assertJsonPath('is_online', true);
        $this->assertTrue((bool) $courier->courierProfile->fresh()->is_online);

        $delivery->update(['status' => 'delivered']);

        $this->actingAs($courier, 'sanctum')
            ->postJson('/api/v1/courier/toggle-online')
            ->assertOk()
            ->assertJsonPath('is_online', false);
    }
}
