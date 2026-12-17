<?php

namespace Tests\Feature;

use Tests\TestCase;

class PublicAssetTest extends TestCase
{
    public function test_compiled_css_and_vendor_files_are_served_from_public(): void
    {
        $css = $this->get('/css/app.css');
        $css->assertOk();
        $this->assertStringStartsWith('text/css', $css->headers->get('Content-Type'));
        $this->assertNull($css->headers->get('Set-Cookie'));

        $this->get('/vendor/fontawesome/css/all.min.css')->assertOk();
        $this->get('/fonts/inter-latin-wght-normal.woff2')
            ->assertOk()
            ->assertHeader('Content-Type', 'font/woff2');
    }

    public function test_missing_files_and_paths_outside_public_are_refused(): void
    {
        $this->get('/css/inexistant.css')->assertNotFound();
        $this->get('/css/../../.env')->assertNotFound();
        $this->get('/vendor/..%2F..%2F.env')->assertNotFound();
        $this->get('/css/..%2F..%2Fcomposer.json')->assertNotFound();
        $this->get('/vendor/..%2Findex.php')->assertNotFound();
    }
}
