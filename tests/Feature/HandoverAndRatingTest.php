<?php

namespace Tests\Feature;

use App\Models\CourierProfile;
use App\Models\Delivery;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Remise du colis : le destinataire signe sur le téléphone du livreur et peut
 * le noter de 1 à 5 étoiles. Livreur en ligne / hors ligne.
 */
class HandoverAndRatingTest extends TestCase
{
    use RefreshDatabase;

    // Image PNG 1 × 1 valide
    private const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

    private function courier(array $profile = []): User
    {
        $user = User::factory()->create(['role' => 'courier']);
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

    private function delivery(User $courier, array $attributes = []): Delivery
    {
        $client = User::factory()->create(['role' => 'client']);

        return Delivery::create(array_merge([
            'tracking_code' => 'ANG-' . strtoupper(substr(md5(uniqid('', true)), 0, 8)),
            'otp_code' => '4821',
            'client_id' => $client->id,
            'courier_id' => $courier->id,
            'pickup_address' => 'Grand Marché',
            'pickup_latitude' => 6.1264,
            'pickup_longitude' => 1.2163,
            'dropoff_address' => 'Lébéné',
            'dropoff_latitude' => 6.1550,
            'dropoff_longitude' => 1.2290,
            'recipient_name' => 'Koffi Mensah',
            'recipient_phone' => '+22890112233',
            'delivery_fee' => 2000,
            'status' => 'in_transit',
        ], $attributes));
    }

    public function test_recipient_signs_and_rates_on_the_courier_phone(): void
    {
        Storage::fake('public');
        $courier = $this->courier();
        $delivery = $this->delivery($courier);

        $this->actingAs($courier, 'sanctum')
            ->postJson("/api/v1/courier/deliveries/{$delivery->id}/complete-otp", [
                'otp_code' => '4821',
                'recipient_signature_data' => 'data:image/png;base64,' . self::PNG,
                'rating' => 4,
            ])
            ->assertOk()
            ->assertJsonPath('delivery.status', 'delivered')
            ->assertJsonPath('delivery.rating', 4);

        $delivery->refresh();
        $this->assertStringEndsWith('.png', $delivery->recipient_signature_path);
        Storage::disk('public')->assertExists($delivery->recipient_signature_path);
        $this->assertSame(base64_decode(self::PNG), Storage::disk('public')->get($delivery->recipient_signature_path));
    }

    public function test_an_unreadable_signature_is_refused_and_the_delivery_stays_open(): void
    {
        Storage::fake('public');
        $courier = $this->courier();
        $delivery = $this->delivery($courier);

        foreach (['data:image/png;base64,' . base64_encode('pas une image'), 'data:image/svg+xml;base64,PHN2Zz4=', 'n\'importe quoi'] as $bad) {
            $this->actingAs($courier, 'sanctum')
                ->postJson("/api/v1/courier/deliveries/{$delivery->id}/complete-otp", [
                    'otp_code' => '4821',
                    'recipient_signature_data' => $bad,
                ])
                ->assertStatus(422);
        }

        $this->actingAs($courier, 'sanctum')
            ->postJson("/api/v1/courier/deliveries/{$delivery->id}/complete-otp", ['otp_code' => '4821', 'rating' => 6])
            ->assertStatus(422);

        $this->assertSame('in_transit', $delivery->fresh()->status);
        $this->assertEmpty(Storage::disk('public')->allFiles());
    }

    public function test_a_wrong_code_does_not_keep_the_signature(): void
    {
        Storage::fake('public');
        $courier = $this->courier();
        $delivery = $this->delivery($courier);

        $this->actingAs($courier, 'sanctum')
            ->postJson("/api/v1/courier/deliveries/{$delivery->id}/complete-otp", [
                'otp_code' => '0000',
                'recipient_signature_data' => 'data:image/png;base64,' . self::PNG,
                'rating' => 5,
            ])
            ->assertStatus(422);

        $this->assertNull($delivery->fresh()->rating);
        $this->assertEmpty(Storage::disk('public')->allFiles());
    }

    public function test_the_courier_sees_his_average_rating_in_his_wallet(): void
    {
        $courier = $this->courier();
        $this->delivery($courier, ['status' => 'delivered', 'rating' => 5]);
        $this->delivery($courier, ['status' => 'delivered', 'rating' => 4]);
        $this->delivery($courier, ['status' => 'delivered', 'rating' => 4]);
        $this->delivery($courier, ['status' => 'delivered']); // pas notée

        $this->actingAs($courier, 'sanctum')
            ->getJson('/api/v1/courier/wallet')
            ->assertOk()
            ->assertJsonPath('rating_average', 4.3)
            ->assertJsonPath('rating_count', 3);
    }

    public function test_the_admin_sees_ratings_as_stars(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $courier = $this->courier();
        $this->delivery($courier, ['status' => 'delivered', 'rating' => 5]);
        $this->delivery($courier, ['status' => 'delivered', 'rating' => 3]);

        $this->actingAs($admin)->get('/admin/couriers')
            ->assertOk()
            ->assertSee('(2 avis)', false)
            ->assertSee('fa-star', false);

        $this->actingAs($admin)->get('/admin/couriers/' . $courier->courierProfile->id)
            ->assertOk()
            ->assertSee('4,0 / 5', false);

        $this->actingAs($admin)->get('/admin/deliveries')
            ->assertOk()
            ->assertDontSee('⭐', false);
    }

    public function test_an_offline_courier_gets_no_jobs(): void
    {
        $courier = $this->courier(['is_online' => false]);
        $other = $this->courier();
        $this->delivery($other, ['courier_id' => null, 'status' => 'pending']);

        $this->actingAs($courier, 'sanctum')
            ->getJson('/api/v1/courier/available-orders')
            ->assertOk()
            ->assertJsonCount(0, 'deliveries');
    }

    public function test_logging_out_puts_the_courier_offline(): void
    {
        $online = $this->courier(['is_online' => true]);
        $token = $online->createToken('app')->plainTextToken;

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/v1/logout')
            ->assertOk();

        $this->assertFalse((bool) $online->courierProfile->fresh()->is_online);
    }

    public function test_uploaded_pictures_are_served_without_the_storage_link(): void
    {
        Storage::fake('public');
        Storage::disk('public')->put('kyc/signatures/abc.png', base64_decode(self::PNG));
        Storage::disk('public')->put('kyc/notes.txt', 'secret');

        $this->get('/storage/kyc/signatures/abc.png')
            ->assertOk()
            ->assertHeader('Content-Type', 'image/png');

        $this->get('/storage/kyc/notes.txt')->assertNotFound();
        $this->get('/storage/kyc/inexistant.png')->assertNotFound();
        $this->get('/storage/..%2F..%2F.env')->assertNotFound();
        $this->get('/storage/kyc/..%2F..%2F..%2Fcomposer.json')->assertNotFound();
    }
}
