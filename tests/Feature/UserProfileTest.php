<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class UserProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_update_profile_info_and_avatar(): void
    {
        Storage::fake('public');

        $user = User::factory()->create([
            'name' => 'John Doe',
            'phone' => '+22890001122',
            'role' => 'client',
        ]);

        $token = $user->createToken('test')->plainTextToken;

        $file = UploadedFile::fake()->image('avatar.jpg');

        $response = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/v1/user/profile', [
                'name' => 'Jane Doe Updated',
                'phone' => '+22899887766',
                'avatar' => $file,
            ]);

        $response->assertStatus(200)
            ->assertJsonPath('user.name', 'Jane Doe Updated')
            ->assertJsonPath('user.phone', '+22899887766');

        $user->refresh();
        $this::assertEquals('Jane Doe Updated', $user->name);
        $this::assertEquals('+22899887766', $user->phone);
        $this::assertNotNull($user->avatar);

        Storage::disk('public')->assertExists($user->avatar);
    }

    public function test_user_can_change_password(): void
    {
        $user = User::factory()->create([
            'password' => Hash::make('oldpassword123'),
        ]);

        $token = $user->createToken('test')->plainTextToken;

        $response = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/v1/user/change-password', [
                'current_password' => 'oldpassword123',
                'new_password' => 'newsecretpassword',
                'new_password_confirmation' => 'newsecretpassword',
            ]);

        $response->assertStatus(200);

        $user->refresh();
        $this::assertTrue(Hash::check('newsecretpassword', $user->password));
    }
}
