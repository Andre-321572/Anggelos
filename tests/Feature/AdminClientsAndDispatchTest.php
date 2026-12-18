<?php

namespace Tests\Feature;

use App\Models\CourierProfile;
use App\Models\Delivery;
use App\Models\User;
use App\Notifications\AdminAlert;
use App\Services\DispatchService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Administration : alertes d'inscription, liste des clients, et diagnostic
 * « pourquoi ce livreur ne reçoit pas la course ».
 */
class AdminClientsAndDispatchTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->create(['role' => 'admin', 'name' => 'Admin Anggelos']);
    }

    private function registerClient(string $name = 'Ama Mensah', string $phone = '+22891112233'): User
    {
        $this->postJson('/api/v1/register/client', [
            'name' => $name,
            'email' => strtolower(str_replace(' ', '.', $name)) . '@exemple.tg',
            'phone' => $phone,
            'password' => 'secret123',
        ])->assertCreated();

        return User::where('phone', $phone)->firstOrFail();
    }

    public function test_a_new_client_alerts_the_admin_and_appears_in_the_clients_list(): void
    {
        $client = $this->registerClient();

        // Alerte enregistrée pour l'administrateur
        $this->assertSame(1, $this->admin->unreadNotifications()->count());
        $alert = $this->admin->unreadNotifications()->first();
        $this->assertSame('client', $alert->data['kind']);
        $this->assertSame('Nouveau client inscrit', $alert->data['title']);
        $this->assertStringContainsString('Ama Mensah', $alert->data['message']);

        // Cloche : compteur et dernière alerte
        $this->actingAs($this->admin)->getJson('/admin/notifications/feed')
            ->assertOk()
            ->assertJsonPath('unread', 1)
            ->assertJsonPath('unread_clients', 1)
            ->assertJsonPath('items.0.title', 'Nouveau client inscrit');

        // Liste des clients : le client y est, et l'alerte est lue
        $this->actingAs($this->admin)->get('/admin/clients')
            ->assertOk()
            ->assertSee('Ama Mensah')
            ->assertSee('+22891112233');
        $this->assertSame(0, $this->admin->unreadNotifications()->count());

        // Recherche et fiche du client
        $this->registerClient('Kossi Agbo', '+22897778899');
        $this->actingAs($this->admin)->get('/admin/clients?q=Kossi')
            ->assertOk()
            ->assertSee('Kossi Agbo')
            ->assertViewHas('clients', fn ($clients) => $clients->total() === 1 && $clients->first()->name === 'Kossi Agbo');
        $this->actingAs($this->admin)->get('/admin/clients/' . $client->id)
            ->assertOk()
            ->assertSee('Ama Mensah')
            ->assertSee('Suspendre le compte');

        // Tableau de bord : derniers clients inscrits
        $this->actingAs($this->admin)->get('/admin/dashboard')
            ->assertOk()
            ->assertSee('Derniers Clients Inscrits')
            ->assertSee('Kossi Agbo');
    }

    public function test_opening_an_alert_marks_it_read_and_opens_the_client(): void
    {
        $client = $this->registerClient();
        $alert = $this->admin->unreadNotifications()->first();

        $this->actingAs($this->admin)->get('/admin/notifications/' . $alert->id)
            ->assertRedirect('/admin/clients/' . $client->id);
        $this->assertNotNull($alert->fresh()->read_at);

        $this->actingAs($this->admin)->get('/admin/notifications')->assertOk()->assertSee('Nouveau client inscrit');
    }

    public function test_a_new_courier_alerts_the_admin(): void
    {
        Storage::fake('public');

        $this->post('/api/v1/register/courier', [
            'name' => 'Yao Livreur',
            'email' => 'yao@exemple.tg',
            'phone' => '+22892223344',
            'password' => 'secret123',
            'id_card_type' => 'CNI',
            'id_card_number' => 'TG-123',
            'id_card_recto' => UploadedFile::fake()->image('recto.jpg'),
            'id_card_verso' => UploadedFile::fake()->image('verso.jpg'),
            'vehicle_type' => 'Motorcycle',
            'vehicle_plate' => 'TG-4521-AB',
            'vehicle_photo' => UploadedFile::fake()->image('moto.jpg'),
            'vehicle_plate_photo' => UploadedFile::fake()->image('plaque.jpg'),
        ], ['Accept' => 'application/json'])->assertCreated();

        $alert = $this->admin->unreadNotifications()->first();
        $this->assertSame('courier', $alert->data['kind']);
        $this->assertSame('Nouveau livreur à valider', $alert->data['title']);

        // Dossier ouvert : alerte lue
        $profile = CourierProfile::firstOrFail();
        $this->actingAs($this->admin)->get('/admin/couriers/' . $profile->id)->assertOk();
        $this->assertSame(0, $this->admin->unreadNotifications()->count());
    }

    public function test_suspending_a_client_logs_them_out_of_the_app(): void
    {
        $client = $this->registerClient();
        $this->assertSame(1, $client->tokens()->count());

        $this->actingAs($this->admin)->post('/admin/clients/' . $client->id . '/toggle')->assertRedirect();
        $this->assertFalse($client->fresh()->is_active);
        $this->assertSame(0, $client->tokens()->count());

        $this->postJson('/api/v1/login', ['email' => 'ama.mensah@exemple.tg', 'password' => 'secret123'])->assertStatus(403);

        $this->actingAs($this->admin)->post('/admin/clients/' . $client->id . '/toggle');
        $this->assertTrue($client->fresh()->is_active);
    }

    public function test_only_admins_reach_the_clients_pages(): void
    {
        $client = $this->registerClient();

        $this->get('/admin/clients')->assertRedirect();
        $this->getJson('/admin/notifications/feed')->assertStatus(401);
    }

    private function courier(string $name, array $profile = []): CourierProfile
    {
        $user = User::factory()->create(['role' => 'courier', 'name' => $name, 'phone' => '+228' . random_int(90000000, 99999999)]);

        return CourierProfile::create(array_merge([
            'user_id' => $user->id,
            'status' => 'approved',
            'vehicle_type' => 'Motorcycle',
            'vehicle_photo_path' => 'kyc/vehicles/moto.jpg',
            'is_online' => true,
            'current_latitude' => 6.1270,
            'current_longitude' => 1.2170,
            'last_location_updated_at' => now(),
            'balance' => 0,
            'cash_on_hand' => 0,
        ], $profile));
    }

    private function pendingDelivery(array $overrides = []): Delivery
    {
        $client = User::factory()->create(['role' => 'client']);

        return Delivery::create(array_merge([
            'tracking_code' => 'ANG-' . strtoupper(substr(md5(uniqid('', true)), 0, 8)),
            'otp_code' => '1234',
            'client_id' => $client->id,
            'pickup_address' => 'Grand Marché',
            'pickup_latitude' => 6.1264,
            'pickup_longitude' => 1.2163,
            'dropoff_address' => 'Lébéné',
            'dropoff_latitude' => 6.1550,
            'dropoff_longitude' => 1.2290,
            'recipient_name' => 'Koffi',
            'recipient_phone' => '+22890112233',
            'delivery_fee' => 1500,
            'vehicle_type' => 'Motorcycle',
            'status' => 'pending',
        ], $overrides));
    }

    public function test_the_dispatch_diagnosis_explains_why_each_courier_does_or_does_not_see_the_order(): void
    {
        $ready = $this->courier('Ready Moto');
        $car = $this->courier('Car Driver', ['vehicle_type' => 'Car']);
        $offline = $this->courier('Offline Moto', ['is_online' => false]);
        $stale = $this->courier('Stale Moto', ['last_location_updated_at' => now()->subMinutes(45)]);
        $far = $this->courier('Far Moto', ['current_latitude' => 6.30, 'current_longitude' => 1.40]);
        $busy = $this->courier('Busy Moto');
        $this->pendingDelivery(['status' => 'accepted', 'courier_id' => $busy->user_id, 'tracking_code' => 'ANG-BUSY0001']);
        $ready->user->update(['expo_push_token' => 'ExponentPushToken[abc]']);
        $stale->user->update(['expo_push_token' => 'ExponentPushToken[def]']);

        $delivery = $this->pendingDelivery();
        $rows = app(DispatchService::class)->diagnose($delivery)->keyBy(fn ($row) => $row['profile']->user->name);

        $this->assertTrue($rows['Ready Moto']['sees']);
        $this->assertTrue($rows['Ready Moto']['alert']);
        $this->assertSame('Ready Moto', $rows->keys()->first(), 'Les livreurs qui voient la course sont en tête');

        $this->assertStringContainsString('Véhicule différent', $rows['Car Driver']['reasons'][0]);
        $this->assertContains('Hors ligne', $rows['Offline Moto']['reasons']);
        $this->assertStringContainsString('Application fermée', $rows['Stale Moto']['reasons'][0]);
        // Position de 45 min : invisible dans la liste, mais la sonnerie le prévient
        $this->assertFalse($rows['Stale Moto']['sees']);
        $this->assertTrue($rows['Stale Moto']['alert']);
        $this->assertStringContainsString('Trop loin', implode(' ', $rows['Far Moto']['reasons']));
        $this->assertContains('Déjà en course (ANG-BUSY0001)', $rows['Busy Moto']['reasons']);

        // Les alertes des livreurs fermés depuis moins de 2 h partent aussi
        $tokens = app(DispatchService::class)->nearbyCourierPushTokens($delivery);
        $this->assertEqualsCanonicalizing(['ExponentPushToken[abc]', 'ExponentPushToken[def]'], $tokens);

        // Page de la course dans l'administration
        $this->actingAs($this->admin)->get('/admin/deliveries/' . $delivery->id)
            ->assertOk()
            ->assertSee('Pourquoi un livreur reçoit ou ne reçoit pas cette course')
            ->assertSee('Ready Moto')
            ->assertSee('Hors ligne')
            ->assertSee('Déjà en course (ANG-BUSY0001)');

        $this->actingAs($this->admin)->get('/admin/deliveries?status=pending')
            ->assertOk()
            ->assertSee('Pourquoi aucun livreur ?');
    }
}
