<?php

namespace Tests\Feature;

use App\Models\CourierProfile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AnggelosApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_client_registration_and_login(): void
    {
        $response = $this->postJson('/api/v1/register/client', [
            'name' => 'John Client',
            'email' => 'client.test@example.com',
            'phone' => '+22890111111',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ]);

        $response->assertStatus(201)
            ->assertJsonStructure([
                'message',
                'token',
                'user' => ['id', 'name', 'email', 'phone', 'role']
            ]);

        $this->assertDatabaseHas('users', [
            'email' => 'client.test@example.com',
            'role' => 'client',
        ]);
    }

    public function test_courier_registration_defaults_to_pending(): void
    {
        Storage::fake('public');

        $recto = UploadedFile::fake()->image('recto.jpg');
        $verso = UploadedFile::fake()->image('verso.jpg');
        $vehiclePlatePhoto = UploadedFile::fake()->image('plate.jpg');
        $vehiclePhoto = UploadedFile::fake()->image('moto.jpg');

        $response = $this->postJson('/api/v1/register/courier', [
            'name' => 'Paul Courier',
            'email' => 'courier.test@example.com',
            'phone' => '+22890222222',
            'password' => 'password123',
            'password_confirmation' => 'password123',
            'id_card_type' => 'CNI',
            'id_card_number' => 'CNI-12345',
            'id_card_recto' => $recto,
            'id_card_verso' => $verso,
            'vehicle_type' => 'Motorcycle',
            'vehicle_plate' => 'TG-1010-AA',
            'vehicle_plate_photo' => $vehiclePlatePhoto,
            'vehicle_photo' => $vehiclePhoto,
        ]);

        $response->assertStatus(201);

        $this->assertDatabaseHas('courier_profiles', [
            'id_card_number' => 'CNI-12345',
            'status' => 'pending',
        ]);
    }

    public function test_full_delivery_lifecycle(): void
    {
        // 1. Create Client & Get Token
        $client = User::create([
            'name' => 'Client Test',
            'email' => 'client.life@example.com',
            'phone' => '+22890000001',
            'role' => 'client',
            'password' => 'password123',
        ]);

        // 2. Create Approved Courier & Profile
        $courier = User::create([
            'name' => 'Courier Test',
            'email' => 'courier.life@example.com',
            'phone' => '+22890000002',
            'role' => 'courier',
            'password' => 'password123',
        ]);

        CourierProfile::create([
            'user_id' => $courier->id,
            'id_card_type' => 'CNI',
            'id_card_number' => 'CNI-APPROVED-1',
            'id_card_image_path' => 'kyc/sample.jpg',
            'vehicle_type' => 'Motorcycle',
            'vehicle_plate' => 'TG-2222-BB',
            'vehicle_photo_path' => 'kyc/vehicle_sample.jpg',
            'status' => 'approved',
            'is_online' => true,
            'current_latitude' => 6.1264,
            'current_longitude' => 1.2163,
        ]);

        // 3. Client creates delivery
        $createResponse = $this->actingAs($client, 'sanctum')
            ->postJson('/api/v1/client/deliveries', [
                'pickup_address' => 'Point A, Lomé',
                'pickup_latitude' => 6.1264,
                'pickup_longitude' => 1.2163,
                'dropoff_address' => 'Point B, Lomé',
                'dropoff_latitude' => 6.1550,
                'dropoff_longitude' => 1.2290,
                'recipient_name' => 'Jane Recipient',
                'recipient_phone' => '+22899000000',
                'parcel_description' => 'Colis test',
                'parcel_weight_kg' => 2.0,
            ]);

        $createResponse->assertStatus(201);
        $deliveryId = $createResponse->json('delivery.id');

        // 4. Courier fetches available orders
        $availableResponse = $this->actingAs($courier, 'sanctum')
            ->getJson('/api/v1/courier/available-orders');

        $availableResponse->assertStatus(200);

        // 5. Courier accepts delivery
        $acceptResponse = $this->actingAs($courier, 'sanctum')
            ->postJson("/api/v1/courier/deliveries/{$deliveryId}/accept");

        $acceptResponse->assertStatus(200);

        // 6. Courier updates status to picked_up
        $statusResponse = $this->actingAs($courier, 'sanctum')
            ->postJson("/api/v1/courier/deliveries/{$deliveryId}/update-status", [
                'status' => 'picked_up',
                'latitude' => 6.1264,
                'longitude' => 1.2163,
                'note' => 'Colis récupéré',
            ]);

        $statusResponse->assertStatus(200)
            ->assertJsonPath('delivery.status', 'picked_up');
    }

    public function test_dynamic_pricing_estimation(): void
    {
        $client = User::factory()->create(['role' => 'client']);

        $response = $this->actingAs($client, 'sanctum')
            ->postJson('/api/v1/client/deliveries/estimate-price', [
                'pickup_latitude' => 6.1264,
                'pickup_longitude' => 1.2163,
                'dropoff_latitude' => 6.1550,
                'dropoff_longitude' => 1.2290,
                'parcel_weight_kg' => 6.0,
                'vehicle_type' => 'Motorcycle',
            ]);

        $response->assertStatus(200)
            ->assertJsonStructure(['total_fee', 'currency', 'distance_km', 'estimated_duration_minutes', 'breakdown']);
    }

    public function test_push_token_registration(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/user/push-token', [
                'push_token' => 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]',
            ]);

        $response->assertStatus(200);

        $this->assertDatabaseHas('users', [
            'id' => $user->id,
            'expo_push_token' => 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]',
        ]);
    }

    public function test_courier_otp_delivery_validation_and_earnings(): void
    {
        $client = User::create(['name' => 'C', 'email' => 'c.otp@test.com', 'password' => 'password']);
        $courier = User::create(['name' => 'K', 'email' => 'k.otp@test.com', 'role' => 'courier', 'password' => 'password']);
        $profile = CourierProfile::create([
            'user_id' => $courier->id,
            'id_card_image_path' => 'kyc/sample.jpg',
            'vehicle_photo_path' => 'kyc/sample.jpg',
            'status' => 'approved',
            'balance' => 0,
        ]);

        $delivery = \App\Models\Delivery::create([
            'tracking_code' => 'ANG-OTP-100',
            'otp_code' => '7492',
            'client_id' => $client->id,
            'courier_id' => $courier->id,
            'pickup_address' => 'Point A',
            'pickup_latitude' => 6.1,
            'pickup_longitude' => 1.2,
            'dropoff_address' => 'Point B',
            'dropoff_latitude' => 6.2,
            'dropoff_longitude' => 1.3,
            'recipient_name' => 'Recipient',
            'recipient_phone' => '+22890000000',
            'delivery_fee' => 2000,
            'status' => 'in_transit',
        ]);

        $response = $this->actingAs($courier, 'sanctum')
            ->postJson("/api/v1/courier/deliveries/{$delivery->id}/complete-otp", [
                'otp_code' => '7492',
            ]);

        $response->assertStatus(200)
            ->assertJsonPath('delivery.status', 'delivered');

        // 85% of 2000 FCFA = 1700 FCFA credited to balance
        $this->assertDatabaseHas('courier_profiles', [
            'id' => $profile->id,
            'balance' => 1700,
        ]);
    }

    public function test_courier_wallet_and_payout_request(): void
    {
        $courier = User::create(['name' => 'K2', 'email' => 'k2.pay@test.com', 'role' => 'courier', 'password' => 'password']);
        $profile = CourierProfile::create([
            'user_id' => $courier->id,
            'id_card_image_path' => 'kyc/sample.jpg',
            'vehicle_photo_path' => 'kyc/sample.jpg',
            'status' => 'approved',
            'balance' => 5000,
            'mobile_money_provider' => 'T-Money',
            'mobile_money_number' => '+22890112233',
        ]);

        $response = $this->actingAs($courier, 'sanctum')
            ->postJson('/api/v1/courier/wallet/payout', [
                'amount' => 3000,
            ]);

        $response->assertStatus(201);

        $this->assertDatabaseHas('courier_profiles', [
            'id' => $profile->id,
            'balance' => 2000, // 5000 - 3000
        ]);

        $this->assertDatabaseHas('payout_requests', [
            'courier_id' => $courier->id,
            'amount' => 3000,
            'status' => 'pending',
        ]);
    }
}
