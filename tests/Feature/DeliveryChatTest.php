<?php

namespace Tests\Feature;

use App\Models\CourierProfile;
use App\Models\Delivery;
use App\Models\DeliveryCall;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Discussion livreur ↔ client qui a commandé : messages, notes vocales, appels.
 */
class DeliveryChatTest extends TestCase
{
    use RefreshDatabase;

    private User $client;
    private User $courier;
    private Delivery $delivery;

    protected function setUp(): void
    {
        parent::setUp();

        $this->client = User::factory()->create(['role' => 'client', 'name' => 'Afi Client', 'phone' => '+22890000001']);
        $this->courier = User::factory()->create(['role' => 'courier', 'name' => 'Kodjo Livreur', 'phone' => '+22890000002']);
        CourierProfile::create([
            'user_id' => $this->courier->id,
            'status' => 'approved',
            'vehicle_type' => 'Motorcycle',
            'vehicle_photo_path' => 'kyc/vehicles/moto.jpg',
            'is_online' => true,
            'balance' => 0,
            'cash_on_hand' => 0,
        ]);
        $this->delivery = $this->makeDelivery('accepted', $this->courier);
    }

    private function makeDelivery(string $status, ?User $courier): Delivery
    {
        return Delivery::create([
            'tracking_code' => 'ANG-' . strtoupper(substr(md5(uniqid('', true)), 0, 8)),
            'otp_code' => '4821',
            'client_id' => $this->client->id,
            'courier_id' => $courier?->id,
            'pickup_address' => 'Grand Marché',
            'pickup_latitude' => 6.1264,
            'pickup_longitude' => 1.2163,
            'dropoff_address' => 'Lébéné',
            'dropoff_latitude' => 6.1550,
            'dropoff_longitude' => 1.2290,
            'recipient_name' => 'Koffi Destinataire',
            'recipient_phone' => '+22890112233',
            'delivery_fee' => 2000,
            'status' => $status,
        ]);
    }

    private function url(string $suffix = ''): string
    {
        return "/api/v1/deliveries/{$this->delivery->id}/messages{$suffix}";
    }

    // Petit fichier WebM (en-tête EBML suivi de données)
    private function webm(): string
    {
        return 'data:audio/webm;codecs=opus;base64,' . base64_encode("\x1A\x45\xDF\xA3" . str_repeat("\x00\x42", 200));
    }

    public function test_courier_and_client_exchange_messages_and_see_them_read(): void
    {
        $this->actingAs($this->courier, 'sanctum')
            ->postJson($this->url(), ['body' => 'Bonjour, j\'arrive dans 5 minutes'])
            ->assertCreated()
            ->assertJsonPath('message.mine', true)
            ->assertJsonPath('message.type', 'text');

        $this->actingAs($this->client, 'sanctum')
            ->getJson('/api/v1/chat/inbox')
            ->assertJsonPath('total_unread', 1)
            ->assertJsonPath('unread.0.delivery_id', $this->delivery->id)
            ->assertJsonPath('unread.0.from', 'Kodjo Livreur');

        $this->actingAs($this->client, 'sanctum')
            ->getJson($this->url())
            ->assertOk()
            ->assertJsonPath('can_write', true)
            ->assertJsonPath('other.name', 'Kodjo Livreur')
            ->assertJsonPath('other.role', 'courier')
            ->assertJsonPath('messages.0.body', 'Bonjour, j\'arrive dans 5 minutes')
            ->assertJsonPath('messages.0.mine', false);

        $this->actingAs($this->client, 'sanctum')->getJson('/api/v1/chat/inbox')->assertJsonPath('total_unread', 0);

        $first = $this->actingAs($this->client, 'sanctum')->postJson($this->url(), ['body' => 'D\'accord, merci'])->json('message.id');

        $this->actingAs($this->courier, 'sanctum')
            ->getJson($this->url() . '?after=' . ($first - 1))
            ->assertJsonCount(1, 'messages')
            ->assertJsonPath('messages.0.body', 'D\'accord, merci');

        $this->actingAs($this->client, 'sanctum')
            ->getJson($this->url())
            ->assertJsonPath('read_up_to', $first);
    }

    public function test_only_the_courier_and_the_ordering_client_can_chat(): void
    {
        $stranger = User::factory()->create(['role' => 'client']);
        $this->actingAs($stranger, 'sanctum')->getJson($this->url())->assertNotFound();
        $this->actingAs($stranger, 'sanctum')->postJson($this->url(), ['body' => 'Salut'])->assertNotFound();

        // Pas encore de livreur : pas de discussion
        $this->delivery = $this->makeDelivery('pending', null);
        $this->actingAs($this->client, 'sanctum')->getJson($this->url())->assertNotFound();
    }

    public function test_the_chat_closes_when_the_delivery_is_over(): void
    {
        $this->actingAs($this->courier, 'sanctum')->postJson($this->url(), ['body' => 'Je suis là'])->assertCreated();
        $this->delivery->update(['status' => 'delivered']);

        $this->actingAs($this->client, 'sanctum')
            ->getJson($this->url())
            ->assertJsonPath('can_write', false)
            ->assertJsonCount(1, 'messages');

        $this->actingAs($this->client, 'sanctum')->postJson($this->url(), ['body' => 'Merci'])->assertStatus(409);
        $this->actingAs($this->client, 'sanctum')
            ->postJson("/api/v1/deliveries/{$this->delivery->id}/calls", ['offer' => 'v=0'])
            ->assertStatus(409);
    }

    public function test_voice_notes_are_stored_privately_and_played_with_their_secret_link(): void
    {
        Storage::fake('local');

        $response = $this->actingAs($this->courier, 'sanctum')
            ->postJson($this->url('/voice'), ['audio' => $this->webm(), 'duration' => 7])
            ->assertCreated()
            ->assertJsonPath('message.type', 'voice')
            ->assertJsonPath('message.duration_seconds', 7);

        $url = $response->json('message.audio_url');
        $this->assertStringStartsWith('/api/v1/chat/audio/', $url);

        $this->get($url)->assertOk()->assertHeader('Content-Type', 'audio/webm');
        $this->get(preg_replace('#/[^/]+$#', '/mauvais-jeton', $url))->assertNotFound();

        $this->actingAs($this->client, 'sanctum')
            ->getJson('/api/v1/chat/inbox')
            ->assertJsonPath('unread.0.preview', 'Note vocale');

        // Pas un fichier audio, ou trop long
        $this->actingAs($this->courier, 'sanctum')
            ->postJson($this->url('/voice'), ['audio' => 'data:audio/webm;base64,' . base64_encode(str_repeat('x', 300)), 'duration' => 3])
            ->assertStatus(422);
        $this->actingAs($this->courier, 'sanctum')
            ->postJson($this->url('/voice'), ['audio' => $this->webm(), 'duration' => 500])
            ->assertStatus(422);
    }

    public function test_an_in_app_call_is_set_up_answered_and_logged(): void
    {
        // Horloge figée : la durée mesurée ne dépend pas du passage à la seconde suivante
        $this->freezeSecond();

        $call = $this->actingAs($this->courier, 'sanctum')
            ->postJson("/api/v1/deliveries/{$this->delivery->id}/calls", ['offer' => 'v=0 offre'])
            ->assertCreated()
            ->assertJsonPath('call.status', 'ringing')
            ->assertJsonPath('call.i_am', 'caller')
            ->assertJsonPath('call.offer', null)
            ->json('call');

        $this->assertNotEmpty($call['ice_servers']);
        $this->assertSame('+22890000001', $call['other_phone']);
        $this->actingAs($this->client, 'sanctum')
            ->getJson('/api/v1/chat/call-config')
            ->assertOk()
            ->assertJsonPath('ice_servers.0.urls.0', 'stun:stun.l.google.com:19302');

        // Un seul appel à la fois pour la course
        $this->actingAs($this->client, 'sanctum')
            ->postJson("/api/v1/deliveries/{$this->delivery->id}/calls", ['offer' => 'v=0'])
            ->assertStatus(409);

        $this->actingAs($this->client, 'sanctum')
            ->getJson('/api/v1/chat/inbox')
            ->assertJsonPath('incoming_call.id', $call['id'])
            ->assertJsonPath('incoming_call.other_name', 'Kodjo Livreur')
            ->assertJsonPath('incoming_call.other_phone', '+22890000002')
            ->assertJsonPath('incoming_call.offer', 'v=0 offre');

        $this->actingAs($this->client, 'sanctum')
            ->postJson("/api/v1/calls/{$call['id']}/answer", ['answer' => 'v=0 reponse'])
            ->assertOk()
            ->assertJsonPath('call.status', 'active');

        $this->actingAs($this->courier, 'sanctum')
            ->getJson("/api/v1/calls/{$call['id']}")
            ->assertJsonPath('call.status', 'active')
            ->assertJsonPath('call.answer', 'v=0 reponse');

        $this->travel(65)->seconds();
        // Les deux téléphones se signalent pendant l'appel
        $this->actingAs($this->courier, 'sanctum')->getJson("/api/v1/calls/{$call['id']}");
        $this->actingAs($this->client, 'sanctum')->getJson("/api/v1/calls/{$call['id']}");

        $this->actingAs($this->client, 'sanctum')
            ->postJson("/api/v1/calls/{$call['id']}/end")
            ->assertJsonPath('call.status', 'ended');

        $this->actingAs($this->courier, 'sanctum')
            ->getJson($this->url())
            ->assertJsonPath('messages.0.type', 'call')
            ->assertJsonPath('messages.0.body', 'Appel · 1 min 05');

        // Raccrocher deux fois n'inscrit l'appel qu'une fois
        $this->actingAs($this->courier, 'sanctum')->postJson("/api/v1/calls/{$call['id']}/end")->assertOk();
        $this->assertSame(1, \App\Models\DeliveryMessage::where('type', 'call')->count());
    }

    public function test_unanswered_declined_and_lost_calls(): void
    {
        $start = fn (User $who) => $this->actingAs($who, 'sanctum')
            ->postJson("/api/v1/deliveries/{$this->delivery->id}/calls", ['offer' => 'v=0'])
            ->json('call.id');

        // Sans réponse : appel manqué, non lu pour la personne appelée
        $missed = $start($this->courier);
        $this->travel(50)->seconds();
        $this->actingAs($this->client, 'sanctum')->getJson('/api/v1/chat/inbox')
            ->assertJsonPath('incoming_call', null)
            ->assertJsonPath('unread.0.preview', 'Appel manqué');
        $this->assertSame('missed', DeliveryCall::find($missed)->status);

        // Refusé
        $declined = $start($this->client);
        $this->actingAs($this->courier, 'sanctum')->postJson("/api/v1/calls/{$declined}/decline")
            ->assertJsonPath('call.status', 'declined');

        // Répondre à un appel terminé : refusé ; et celui qui appelle ne peut pas « répondre »
        $this->actingAs($this->courier, 'sanctum')->postJson("/api/v1/calls/{$declined}/answer", ['answer' => 'v=0'])
            ->assertStatus(409);
        $this->actingAs($this->client, 'sanctum')->postJson("/api/v1/calls/{$declined}/answer", ['answer' => 'v=0'])
            ->assertStatus(403);

        // Un téléphone ne se signale plus pendant l'appel : appel coupé
        $lost = $start($this->courier);
        $this->actingAs($this->client, 'sanctum')->postJson("/api/v1/calls/{$lost}/answer", ['answer' => 'v=0'])->assertOk();
        $this->travel(40)->seconds();
        $this->actingAs($this->client, 'sanctum')->getJson('/api/v1/chat/inbox');
        $this->assertSame('ended', DeliveryCall::find($lost)->status);

        // Personne d'autre ne peut voir l'appel
        $this->actingAs(User::factory()->create(), 'sanctum')->getJson("/api/v1/calls/{$lost}")->assertNotFound();
    }
}
