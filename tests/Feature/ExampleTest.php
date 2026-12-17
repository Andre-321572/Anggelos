<?php

namespace Tests\Feature;

use Tests\TestCase;

class ExampleTest extends TestCase
{
    public function test_home_page_is_public_and_offers_apk_download(): void
    {
        $this->get('/')
            ->assertOk()
            ->assertSee('Anggelos')
            ->assertSee(route('download.apk'), false)
            ->assertSee('Télécharger l\'APK', false);
    }

    public function test_apk_download_redirects_home_when_file_is_missing(): void
    {
        config(['anggelos.apk_url' => '/downloads/introuvable.apk']);

        $this->get('/telecharger/android')
            ->assertRedirect(route('home') . '#telecharger')
            ->assertSessionHas('apk_unavailable', true);
    }

    public function test_apk_download_serves_the_android_package(): void
    {
        $relative = 'downloads/test-anggelos.apk';
        file_put_contents(public_path($relative), 'fake-apk');
        config(['anggelos.apk_url' => '/' . $relative, 'anggelos.apk_version' => '1.2.3']);

        try {
            $this->get('/telecharger/android')
                ->assertOk()
                ->assertHeader('Content-Type', 'application/vnd.android.package-archive')
                ->assertDownload('Anggelos-1.2.3.apk');
        } finally {
            @unlink(public_path($relative));
        }
    }

    public function test_apk_download_can_point_to_an_external_url(): void
    {
        config(['anggelos.apk_url' => 'https://expo.dev/artifacts/eas/exemple.apk']);

        $this->get('/telecharger/android')
            ->assertRedirect('https://expo.dev/artifacts/eas/exemple.apk');
    }
}
