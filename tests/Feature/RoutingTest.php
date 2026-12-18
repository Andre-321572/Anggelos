<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Itinéraire par la route affiché sur les cartes de l'application.
 */
class RoutingTest extends TestCase
{
    use RefreshDatabase;

    private function fakeOsrm(): void
    {
        Http::fake([
            'router.project-osrm.org/*' => Http::response([
                'code' => 'Ok',
                'routes' => [[
                    'distance' => 4490.6,
                    'duration' => 355.2,
                    'geometry' => ['type' => 'LineString', 'coordinates' => [[1.2163, 6.1264], [1.2200, 6.1400], [1.2290, 6.1550]]],
                ]],
            ]),
        ]);
    }

    public function test_the_road_route_is_returned_as_latitude_longitude_points_and_cached(): void
    {
        $this->fakeOsrm();

        $this->getJson('/api/v1/route?from=6.1264,1.2163&to=6.1550,1.2290')
            ->assertOk()
            ->assertJsonPath('distance_km', 4.49)
            ->assertJsonPath('duration_min', 6)
            ->assertJsonPath('coordinates.0', [6.1264, 1.2163])
            ->assertJsonPath('coordinates.2', [6.155, 1.229]);

        // Même trajet (à quelques mètres près) : réponse du cache, pas de nouvel appel
        $this->getJson('/api/v1/route?from=6.12641,1.21631&to=6.15501,1.22901')->assertOk();
        Http::assertSentCount(1);

        Http::assertSent(fn ($request) => str_contains($request->url(), '/route/v1/driving/1.216300,6.126400;1.229000,6.155000'));
    }

    public function test_invalid_or_too_long_requests_are_refused(): void
    {
        $this->fakeOsrm();

        $this->getJson('/api/v1/route?from=abc&to=6.1550,1.2290')->assertStatus(422);
        $this->getJson('/api/v1/route?from=6.1264,1.2163')->assertStatus(422);
        $this->getJson('/api/v1/route?from=95.0,1.2163&to=6.1550,1.2290')->assertStatus(422);
        // Lomé → Paris : trop long
        $this->getJson('/api/v1/route?from=6.1264,1.2163&to=48.8566,2.3522')->assertStatus(422);

        Http::assertNothingSent();
    }

    public function test_an_unavailable_routing_service_answers_503_without_caching_the_failure(): void
    {
        Http::fake([
            'router.project-osrm.org/*' => Http::sequence()
                ->push(['code' => 'NoRoute'], 400)
                ->push([
                    'code' => 'Ok',
                    'routes' => [[
                        'distance' => 1000,
                        'duration' => 120,
                        'geometry' => ['coordinates' => [[1.2163, 6.1264], [1.2290, 6.1550]]],
                    ]],
                ]),
        ]);

        $this->getJson('/api/v1/route?from=6.1264,1.2163&to=6.1550,1.2290')->assertStatus(503);

        // L'échec n'a pas été mis en cache : le nouvel essai interroge le service
        $this->getJson('/api/v1/route?from=6.1264,1.2163&to=6.1550,1.2290')
            ->assertOk()
            ->assertJsonPath('duration_min', 2);
    }
}
