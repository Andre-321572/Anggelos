<?php

namespace Tests\Feature;

use App\Models\CourierProfile;
use App\Models\Delivery;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PodAndRatingTest extends TestCase
{
    use RefreshDatabase;

    public function test_courier_can_complete_delivery_with_otp_pod_photo_and_signature(): void
    {
        Storage::fake('public');

        $client = User::factory()->create(['role' => 'client']);
        $courierUser = User::factory()->create(['role' => 'courier']);

        $courierProfile = CourierProfile::create([
            'user_id' => $courierUser->id,
            'status' => 'approved',
            'vehicle_type' => 'Motorcycle',
            'vehicle_photo_path' => 'vehicles/moto.jpg',
            'balance' => 0.00,
            'cash_on_hand' => 0.00,
        ]);

        $delivery = Delivery::create([
            'tracking_code' => 'ANG-TEST-999',
            'otp_code' => '4321',
            'client_id' => $client->id,
            'courier_id' => $courierUser->id,
            'pickup_address' => 'Grand Marché',
            'pickup_latitude' => 6.1264,
            'pickup_longitude' => 1.2163,
            'dropoff_address' => 'Lébéné',
            'dropoff_latitude' => 6.1550,
            'dropoff_longitude' => 1.2290,
            'recipient_name' => 'Koffi Mensah',
            'recipient_phone' => '+22890112233',
            'delivery_fee' => 3000.00,
            'cod_amount' => 10000.00,
            'status' => 'in_transit',
        ]);

        $token = $courierUser->createToken('courier_token')->plainTextToken;

        $podPhoto = UploadedFile::fake()->image('pod.jpg');
        $signaturePhoto = UploadedFile::fake()->image('signature.png');

        $response = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson("/api/v1/courier/deliveries/{$delivery->id}/complete-otp", [
                'otp_code' => '4321',
                'pod_photo' => $podPhoto,
                'recipient_signature' => $signaturePhoto,
                'cod_collected' => true,
            ]);

        $response->assertStatus(200)
            ->assertJsonPath('delivery.status', 'delivered');

        $delivery->refresh();
        $this::assertEquals('delivered', $delivery->status);
        $this::assertNotNull($delivery->pod_photo_path);
        $this::assertNotNull($delivery->recipient_signature_path);
        $this::assertTrue($delivery->cod_collected);

        $courierProfile->refresh();
        $this::assertEquals(2550.00, $courierProfile->balance); // 85% of 3000
        $this::assertEquals(10000.00, $courierProfile->cash_on_hand); // COD cash collected
    }

    public function test_client_can_rate_completed_delivery(): void
    {
        $client = User::factory()->create(['role' => 'client']);
        $courierUser = User::factory()->create(['role' => 'courier']);

        $delivery = Delivery::create([
            'tracking_code' => 'ANG-RATE-111',
            'client_id' => $client->id,
            'courier_id' => $courierUser->id,
            'pickup_address' => 'Grand Marché',
            'pickup_latitude' => 6.1264,
            'pickup_longitude' => 1.2163,
            'dropoff_address' => 'Lébéné',
            'dropoff_latitude' => 6.1550,
            'dropoff_longitude' => 1.2290,
            'recipient_name' => 'Koffi Mensah',
            'recipient_phone' => '+22890112233',
            'delivery_fee' => 2500.00,
            'status' => 'delivered',
        ]);

        $token = $client->createToken('client_token')->plainTextToken;

        $response = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson("/api/v1/client/deliveries/{$delivery->id}/rate", [
                'rating' => 5,
                'review_comment' => 'Super livreur rapide et très poli !',
            ]);

        $response->assertStatus(200)
            ->assertJsonPath('delivery.rating', 5);

        $delivery->refresh();
        $this::assertEquals(5, $delivery->rating);
        $this::assertEquals('Super livreur rapide et très poli !', $delivery->review_comment);
    }
}
