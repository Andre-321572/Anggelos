<?php

namespace App\Events;

use App\Models\Delivery;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class DeliveryStatusUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public int $deliveryId;
    public string $trackingCode;
    public string $status;
    public ?string $note;
    public ?float $latitude;
    public ?float $longitude;
    public string $updatedAt;

    public function __construct(Delivery $delivery, ?string $note = null, ?float $latitude = null, ?float $longitude = null)
    {
        $this->deliveryId = $delivery->id;
        $this->trackingCode = $delivery->tracking_code;
        $this->status = $delivery->status;
        $this->note = $note;
        $this->latitude = $latitude;
        $this->longitude = $longitude;
        $this->updatedAt = now()->toIso8601String();
    }

    public function broadcastOn(): array
    {
        return [
            new Channel('delivery.' . $this->deliveryId),
            new Channel('admin-deliveries'),
        ];
    }

    public function broadcastAs(): string
    {
        return 'DeliveryStatusUpdated';
    }
}
