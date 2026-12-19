<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * Image du site que le serveur web de l'hébergeur ne voit pas encore : Laravel la sert.
 */
class SiteImageFallbackTest extends TestCase
{
    public function test_a_site_image_is_served_without_session_cookie(): void
    {
        $response = $this->get('/images/app-telephone.webp');

        $response->assertOk()
            ->assertHeader('Content-Type', 'image/webp')
            ->assertHeaderMissing('Set-Cookie');
        $this->assertStringContainsString('max-age=604800', $response->headers->get('Cache-Control'));
        $this->assertSame(filesize(public_path('images/app-telephone.webp')), (int) $response->headers->get('Content-Length'));
    }

    public function test_only_existing_images_of_the_folder_are_served(): void
    {
        $this->get('/images/absente.png')->assertNotFound();
        $this->get('/images/..%2F..%2F.env')->assertNotFound();
        $this->get('/images/..%2Findex.php')->assertNotFound();
        $this->get('/images/notes.txt')->assertNotFound();
    }
}
