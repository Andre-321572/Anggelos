<?php

namespace Tests\Feature;

use App\Models\CourierProfile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * L'hébergeur bloque les envois de fichiers (erreur 406) : l'application envoie ses
 * photos en base64 dans du JSON.
 */
class Base64PhotoUploadTest extends TestCase
{
    use RefreshDatabase;

    private function photo(string $name = 'photo.jpg', bool $dataUrl = true): string
    {
        $file = UploadedFile::fake()->image($name, 120, 80);
        $base64 = base64_encode(file_get_contents($file->getRealPath()));

        return $dataUrl ? 'data:image/jpeg;base64,' . $base64 : $base64;
    }

    private function courierForm(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Koffi Livreur',
            'email' => 'koffi@example.com',
            'phone' => '+22890333333',
            'password' => 'password123',
            'id_card_type' => 'CNI',
            'id_card_number' => 'CNI-777',
            'vehicle_type' => 'Motorcycle',
            'vehicle_plate' => 'TG-2020-BB',
            'id_card_recto' => $this->photo('recto.jpg'),
            'id_card_verso' => $this->photo('verso.jpg'),
            'vehicle_photo' => $this->photo('moto.jpg'),
            // Base64 sans en-tête « data: » : accepté aussi
            'vehicle_plate_photo' => $this->photo('plaque.jpg', false),
        ], $overrides);
    }

    public function test_a_courier_registers_with_photos_sent_as_base64_json(): void
    {
        Storage::fake('public');

        $this->postJson('/api/v1/register/courier', $this->courierForm())
            ->assertCreated()
            ->assertJsonPath('user.courier_profile.status', 'pending');

        $profile = CourierProfile::firstOrFail();
        foreach (['id_card_recto_path', 'id_card_verso_path', 'vehicle_photo_path', 'vehicle_plate_photo_path'] as $column) {
            $this->assertStringEndsWith('.jpg', $profile->$column);
            Storage::disk('public')->assertExists($profile->$column);
        }
        $this->assertStringStartsWith('kyc/id_cards/recto/', $profile->id_card_recto_path);
    }

    public function test_an_unreadable_photo_is_refused_with_a_clear_message(): void
    {
        Storage::fake('public');

        $this->postJson('/api/v1/register/courier', $this->courierForm([
            'id_card_verso' => 'data:image/jpeg;base64,ceci-n-est-pas-une-photo',
            'vehicle_photo' => 'data:text/plain;base64,' . base64_encode('bonjour'),
        ]))
            ->assertStatus(422)
            ->assertJsonPath('errors.id_card_verso.0', 'La photo verso de la pièce d\'identité est illisible : reprenez la photo.')
            ->assertJsonPath('errors.vehicle_photo.0', 'La photo du véhicule est illisible : reprenez la photo.');

        $this->assertDatabaseCount('users', 0);
    }

    public function test_the_classic_file_upload_still_works(): void
    {
        Storage::fake('public');

        $form = $this->courierForm([
            'id_card_recto' => UploadedFile::fake()->image('recto.jpg'),
            'id_card_verso' => UploadedFile::fake()->image('verso.jpg'),
            'vehicle_photo' => UploadedFile::fake()->image('moto.jpg'),
            'vehicle_plate_photo' => UploadedFile::fake()->image('plaque.jpg'),
        ]);

        $this->post('/api/v1/register/courier', $form, ['Accept' => 'application/json'])->assertCreated();
    }

    public function test_the_profile_photo_is_sent_as_base64_json(): void
    {
        Storage::fake('public');
        $user = User::create([
            'name' => 'Ama Cliente',
            'email' => 'ama@example.com',
            'phone' => '+22890444444',
            'role' => 'client',
            'password' => 'password123',
        ]);
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/user/profile', ['avatar' => $this->photo('avatar.jpg')])
            ->assertOk();

        $avatar = $user->fresh()->avatar;
        $this->assertStringStartsWith('avatars/', $avatar);
        Storage::disk('public')->assertExists($avatar);
    }
}
