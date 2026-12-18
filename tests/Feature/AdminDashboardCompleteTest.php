<?php

namespace Tests\Feature;

use App\Models\Delivery;
use App\Models\Dispute;
use App\Models\MerchantApiKey;
use App\Models\SystemSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminDashboardCompleteTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_access_all_dashboard_modules(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);

        // 1. Dashboard Disputes
        $responseDisputes = $this->actingAs($admin)->get('/admin/disputes');
        $responseDisputes->assertStatus(200);

        // 2. Dashboard Merchants
        $responseMerchants = $this->actingAs($admin)->get('/admin/merchants');
        $responseMerchants->assertStatus(200);

        // 3. Dashboard Pricing
        $responsePricing = $this->actingAs($admin)->get('/admin/pricing');
        $responsePricing->assertStatus(200);

        // 4. Dashboard Reports
        $responseReports = $this->actingAs($admin)->get('/admin/reports');
        $responseReports->assertStatus(200);
    }

    public function test_admin_can_update_pricing_settings(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);

        $response = $this->actingAs($admin)
            ->post('/admin/pricing', [
                'base_fee_motorcycle' => 2000,
                'per_km_rate_motorcycle' => 400,
                'base_fee_car' => 3500,
                'per_km_rate_car' => 600,
                'base_fee_van' => 5000,
                'per_km_rate_van' => 800,
                'base_fee_truck' => 0,
                'per_km_rate_truck' => 500,
                'surge_multiplier' => 1.35,
            ]);

        $response->assertRedirect('/admin/pricing');

        $this::assertEquals('2000', SystemSetting::get('base_fee_motorcycle'));
        $this::assertEquals('0', SystemSetting::get('base_fee_truck'));
        $this::assertEquals('500', SystemSetting::get('per_km_rate_truck'));
        $this::assertEquals('1.35', SystemSetting::get('surge_multiplier'));
    }

    public function test_admin_can_export_reports_csv(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);

        $response = $this->actingAs($admin)->get('/admin/reports/export-csv');

        $response->assertStatus(200);
        $this::assertTrue(str_contains($response->headers->get('Content-Disposition'), 'anggelos_rapport_livraisons'));
    }
}
