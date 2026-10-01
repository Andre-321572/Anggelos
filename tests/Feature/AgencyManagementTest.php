<?php

namespace Tests\Feature;

use App\Models\Agency;
use App\Models\CourierProfile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AgencyManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_create_partner_agency(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);

        $response = $this->actingAs($admin)
            ->post('/admin/agencies', [
                'name' => 'Express Togo Logistics Sarl',
                'email' => 'contact@expresstogo.com',
                'phone' => '+22890001122',
                'address' => 'Avenue de la Chance, Lomé',
                'commission_rate' => 12.50,
            ]);

        $response->assertRedirect('/admin/agencies');

        $this::assertDatabaseHas('agencies', [
            'name' => 'Express Togo Logistics Sarl',
            'email' => 'contact@expresstogo.com',
            'commission_rate' => 12.50,
        ]);
    }

    public function test_courier_can_belong_to_agency(): void
    {
        $agency = Agency::create([
            'name' => 'Lomé Express Fleet',
            'email' => 'fleet@lome.com',
            'phone' => '+22891223344',
            'commission_rate' => 10.00,
        ]);

        $courierUser = User::factory()->create(['role' => 'courier']);
        $profile = CourierProfile::create([
            'user_id' => $courierUser->id,
            'agency_id' => $agency->id,
            'status' => 'approved',
            'vehicle_type' => 'Motorcycle',
            'vehicle_photo_path' => 'vehicles/moto.jpg',
        ]);

        $this::assertEquals('Lomé Express Fleet', $profile->agency->name);
        $this::assertEquals(1, $agency->couriers()->count());
    }
}
