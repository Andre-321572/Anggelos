<?php

namespace App\Events;

use App\Models\User;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class CourierLocationUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public int $courierId;
    public string $courierName;
    public float $latitude;
    public float $longitude;
    public string $updatedAt;

    public function __construct(User $courier, float $latitude, float $longitude)
    {
        $this->courierId = $courier->id;
        $this->courierName = $courier->name;
        $this->latitude = $latitude;
        $this->longitude = $longitude;
        $this->updatedAt = now()->toIso8601String();
    }

    public function broadcastOn(): array
    {
        return [
            new Channel('courier-locations'),
            new Channel('courier.' . $this->courierId),
        ];
    }

    public function broadcastAs(): string
    {
        return 'CourierLocationUpdated';
    }
}
