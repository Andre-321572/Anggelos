<?php

namespace Database\Seeders;

use App\Models\CourierProfile;
use App\Models\Delivery;
use App\Models\DeliveryLog;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // 1. Super Admin User
        $admin = User::updateOrCreate(
            ['email' => 'admin@anggelos.com'],
            [
                'name' => 'Super Administrator',
                'phone' => '+22890000000',
                'role' => 'admin',
                'password' => Hash::make('password'),
            ]
        );

        // 2. Client User (Entreprise / Particulier)
        $client = User::updateOrCreate(
            ['email' => 'client@anggelos.com'],
            [
                'name' => 'BioFarm Trading SA',
                'phone' => '+22891234567',
                'role' => 'client',
                'password' => Hash::make('password'),
            ]
        );

        // 3. Approved Courier
        $courierApproved = User::updateOrCreate(
            ['email' => 'kofi@anggelos.com'],
            [
                'name' => 'Kofi Mensah',
                'phone' => '+22892345678',
                'role' => 'courier',
                'password' => Hash::make('password'),
            ]
        );

        CourierProfile::updateOrCreate(
            ['user_id' => $courierApproved->id],
            [
                'id_card_type' => 'CNI',
                'id_card_number' => 'CNI-TG-2026-99481',
                'id_card_recto_path' => 'kyc/id_cards/sample_cni_recto.jpg',
                'id_card_verso_path' => 'kyc/id_cards/sample_cni_verso.jpg',
                'id_card_image_path' => 'kyc/id_cards/sample_cni_recto.jpg',
                'vehicle_type' => 'Motorcycle',
                'vehicle_plate' => 'TG-4892-AZ',
                'vehicle_plate_photo_path' => 'kyc/vehicles/sample_plate.jpg',
                'vehicle_photo_path' => 'kyc/vehicles/sample_moto.jpg',
                'status' => 'approved',
                'is_online' => true,
                'current_latitude' => 6.1375,
                'current_longitude' => 1.2125,
                'last_location_updated_at' => now(),
            ]
        );

        // 4. Pending Courier (Requires Admin KYC Approval)
        $courierPending = User::updateOrCreate(
            ['email' => 'yawvi@anggelos.com'],
            [
                'name' => 'Yawvi Koffi',
                'phone' => '+22893456789',
                'role' => 'courier',
                'password' => Hash::make('password'),
            ]
        );

        CourierProfile::updateOrCreate(
            ['user_id' => $courierPending->id],
            [
                'id_card_type' => 'Carte Electeur',
                'id_card_number' => 'CE-2024-8831',
                'id_card_recto_path' => 'kyc/id_cards/sample_ce_recto.jpg',
                'id_card_verso_path' => 'kyc/id_cards/sample_ce_verso.jpg',
                'id_card_image_path' => 'kyc/id_cards/sample_ce_recto.jpg',
                'vehicle_type' => 'Bicycle',
                'vehicle_plate' => null,
                'vehicle_plate_photo_path' => null,
                'vehicle_photo_path' => 'kyc/vehicles/sample_velo.jpg',
                'status' => 'pending',
                'is_online' => false,
            ]
        );

        // 5. Sample Deliveries
        $del1 = Delivery::updateOrCreate(
            ['tracking_code' => 'ANG-X781-402'],
            [
                'client_id' => $client->id,
                'courier_id' => $courierApproved->id,
                'pickup_address' => 'Grand Marché de Lomé, BP 102',
                'pickup_latitude' => 6.1264,
                'pickup_longitude' => 1.2163,
                'dropoff_address' => 'Quartier Lébéné, Rue des Palmiers',
                'dropoff_latitude' => 6.1550,
                'dropoff_longitude' => 1.2290,
                'recipient_name' => 'Ablavi Johnson',
                'recipient_phone' => '+22899887766',
                'parcel_description' => 'Carton d\'échantillons de jus de fruits',
                'parcel_weight_kg' => 3.5,
                'delivery_fee' => 3000.00,
                'status' => 'in_transit',
                'pickup_at' => now()->subMinutes(20),
            ]
        );

        DeliveryLog::firstOrCreate(
            ['delivery_id' => $del1->id, 'status' => 'in_transit'],
            [
                'note' => 'Colis récupéré et en route vers Lébéné',
                'latitude' => 6.1375,
                'longitude' => 1.2125,
            ]
        );

        $del2 = Delivery::updateOrCreate(
            ['tracking_code' => 'ANG-M902-115'],
            [
                'client_id' => $client->id,
                'courier_id' => null,
                'pickup_address' => 'Zone Industrielle Akodésséwa',
                'pickup_latitude' => 6.1410,
                'pickup_longitude' => 1.2650,
                'dropoff_address' => 'Hôtel 2 Février, Lomé',
                'dropoff_latitude' => 6.1310,
                'dropoff_longitude' => 1.2150,
                'recipient_name' => 'Monsieur le Directeur Marketing',
                'recipient_phone' => '+22890112233',
                'parcel_description' => 'Documents administratifs confidentiels',
                'parcel_weight_kg' => 0.5,
                'delivery_fee' => 2000.00,
                'status' => 'pending',
            ]
        );

        DeliveryLog::firstOrCreate(
            ['delivery_id' => $del2->id, 'status' => 'pending'],
            [
                'note' => 'Livraison enregistrée. En attente de livreur.',
                'latitude' => 6.1410,
                'longitude' => 1.2650,
            ]
        );

        // 6. Delivered Delivery with POD, COD & 5-Star Rating
        $del3 = Delivery::updateOrCreate(
            ['tracking_code' => 'ANG-POD-889'],
            [
                'client_id' => $client->id,
                'courier_id' => $courierApproved->id,
                'pickup_address' => 'Supermarché Champion, Boulevard du 13 Janvier',
                'pickup_latitude' => 6.1300,
                'pickup_longitude' => 1.2180,
                'dropoff_address' => 'Résidence La Pampa, Tokoin Hôpital',
                'dropoff_latitude' => 6.1450,
                'dropoff_longitude' => 1.2100,
                'recipient_name' => 'Elom Lawson',
                'recipient_phone' => '+22898765432',
                'parcel_description' => 'Électronique & Accessoires',
                'parcel_weight_kg' => 2.0,
                'delivery_fee' => 2500.00,
                'cod_amount' => 15000.00,
                'cod_collected' => true,
                'pod_photo_path' => 'kyc/id_cards/sample_cni_recto.jpg',
                'recipient_signature_path' => 'kyc/id_cards/sample_cni_verso.jpg',
                'rating' => 5,
                'review_comment' => 'Excellente livraison, colis reçu en parfait état avec signature !',
                'status' => 'delivered',
                'pickup_at' => now()->subHours(2),
                'delivered_at' => now()->subHour(),
            ]
        );

        DeliveryLog::firstOrCreate(
            ['delivery_id' => $del3->id, 'status' => 'delivered'],
            [
                'note' => 'Colis remis en main propre contre signature et encaissement COD de 15000 FCFA',
                'latitude' => 6.1450,
                'longitude' => 1.2100,
            ]
        );

        // 7. Sample Logistics Agencies
        $agency = \App\Models\Agency::updateOrCreate(
            ['email' => 'contact@lomeflash.tg'],
            [
                'name' => 'Lomé Flash Logistics Sarl',
                'phone' => '+22890554433',
                'address' => 'Boulevard du 13 Janvier, Lomé',
                'commission_rate' => 10.00,
            ]
        );

        $courierApproved->courierProfile->agency_id = $agency->id;
        $courierApproved->courierProfile->save();

        // 8. Sample Merchant API Key
        \App\Models\MerchantApiKey::updateOrCreate(
            ['api_key' => 'ang_live_demo_merchant_token_2026'],
            [
                'user_id' => $client->id,
                'name' => 'Boutique E-Commerce Lomé',
                'webhook_url' => 'https://example.com/api/anggelos-webhook',
                'webhook_secret' => 'whsec_demo_secret_key_12345',
                'is_active' => true,
            ]
        );

        // 9. Sample Dispute
        \App\Models\Dispute::firstOrCreate(
            ['delivery_id' => $del1->id, 'issue_type' => 'Retard d\'acheminement'],
            [
                'user_id' => $client->id,
                'description' => 'Le colis en transit a pris plus de 45 minutes pour parcourir la distance.',
                'status' => 'open',
            ]
        );
    }
}
