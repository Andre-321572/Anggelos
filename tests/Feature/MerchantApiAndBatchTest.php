<?php

namespace Tests\Feature;

use App\Models\Delivery;
use App\Models\MerchantApiKey;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;

use Tests\TestCase;

class MerchantApiAndBatchTest extends TestCase
{
    use RefreshDatabase;

    public function test_merchant_can_generate_api_key_and_inject_e_commerce_order(): void
    {
        Http::fake();

        $merchantUser = User::factory()->create(['role' => 'client', 'name' => 'Boutique E-Commerce Lomé']);
        $token = $merchantUser->createToken('merchant_token')->plainTextToken;

        // 1. Générer la clé API
        $responseKey = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/v1/merchant/keys', [
                'name' => 'Shopify Store Lomé',
                'webhook_url' => 'https://myshop.com/api/webhooks/anggelos',
            ]);

        $responseKey->assertStatus(201)
            ->assertJsonPath('merchant_api_key.name', 'Shopify Store Lomé');

        $apiKeyObj = MerchantApiKey::where('user_id', $merchantUser->id)->first();
        $this::assertNotNull($apiKeyObj);

        // 2. Injecter une commande e-commerce via la clé API (Header X-Api-Key)
        $responseDelivery = $this->withHeader('X-Api-Key', $apiKeyObj->api_key)
            ->postJson('/api/v1/merchant-api/deliveries', [
                'merchant_reference' => '#SHOPIFY-8819',
                'pickup_address' => 'Magasin Akodésséwa, Lomé',
                'pickup_latitude' => 6.1410,
                'pickup_longitude' => 1.2650,
                'dropoff_address' => 'Tokoin Hôpital, Lomé',
                'dropoff_latitude' => 6.1450,
                'dropoff_longitude' => 1.2100,
                'recipient_name' => 'Koffi Paul',
                'recipient_phone' => '+22891112233',
                'cod_amount' => 12500.00,
            ]);

        $responseDelivery->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.merchant_reference', '#SHOPIFY-8819');

        $this::assertDatabaseHas('deliveries', [
            'merchant_reference' => '#SHOPIFY-8819',
            'client_id' => $merchantUser->id,
            'cod_amount' => 12500.00,
        ]);
    }

    public function test_client_can_create_batch_multi_drop_deliveries(): void
    {
        $client = User::factory()->create(['role' => 'client', 'name' => 'BioFarm Trading']);
        $token = $client->createToken('client_token')->plainTextToken;

        $response = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/v1/client/deliveries/batch', [
                'pickup_address' => 'Entrepôt Central BioFarm, Lomé',
                'pickup_latitude' => 6.1264,
                'pickup_longitude' => 1.2163,
                'vehicle_type' => 'Motorcycle',
                'items' => [
                    [
                        'dropoff_address' => 'Client A, Lébéné',
                        'dropoff_latitude' => 6.1550,
                        'dropoff_longitude' => 1.2290,
                        'recipient_name' => 'Ablavi A',
                        'recipient_phone' => '+22899001122',
                        'cod_amount' => 5000.00,
                    ],
                    [
                        'dropoff_address' => 'Client B, Kodjoviakopé',
                        'dropoff_latitude' => 6.1200,
                        'dropoff_longitude' => 1.2050,
                        'recipient_name' => 'Yawvi B',
                        'recipient_phone' => '+22899334455',
                        'cod_amount' => 8000.00,
                    ],
                ],
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('message', '2 livraisons groupées créées avec succès !');

        $this::assertEquals(2, Delivery::where('client_id', $client->id)->whereNotNull('batch_code')->count());
    }
}
