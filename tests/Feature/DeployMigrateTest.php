<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Tests\TestCase;

class DeployMigrateTest extends TestCase
{
    use RefreshDatabase;

    private const TOKEN = 'test-deploy-token-0123456789abcdef0123456789';

    public function test_endpoint_is_hidden_when_no_token_is_configured(): void
    {
        config(['anggelos.deploy_token' => null]);

        $this->withToken('')->postJson('/api/deploy/migrate')->assertNotFound();
    }

    public function test_short_or_wrong_tokens_are_rejected(): void
    {
        config(['anggelos.deploy_token' => 'trop-court']);
        $this->withToken('trop-court')->postJson('/api/deploy/migrate')->assertNotFound();

        config(['anggelos.deploy_token' => self::TOKEN]);
        $this->withToken('mauvaise-cle-mauvaise-cle-mauvaise-cle')->postJson('/api/deploy/migrate')->assertNotFound();
        $this->postJson('/api/deploy/migrate')->assertNotFound();
    }

    public function test_valid_token_runs_migrations(): void
    {
        config(['anggelos.deploy_token' => self::TOKEN]);
        Artisan::spy();

        $this->withToken(self::TOKEN)->postJson('/api/deploy/migrate')
            ->assertOk()
            ->assertJsonPath('ok', true);

        Artisan::shouldHaveReceived('call')->with('migrate', ['--force' => true]);
    }
}
