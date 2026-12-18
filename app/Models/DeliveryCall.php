<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DeliveryCall extends Model
{
    public const RINGING = 'ringing';
    public const ACTIVE = 'active';
    public const OPEN = [self::RINGING, self::ACTIVE];

    protected $fillable = [
        'delivery_id',
        'caller_id',
        'callee_id',
        'status',
        'offer',
        'answer',
        'answered_at',
        'ended_at',
        'caller_seen_at',
        'callee_seen_at',
    ];

    protected $hidden = ['offer', 'answer'];

    protected $casts = [
        'answered_at' => 'datetime',
        'ended_at' => 'datetime',
        'caller_seen_at' => 'datetime',
        'callee_seen_at' => 'datetime',
    ];

    public function delivery()
    {
        return $this->belongsTo(Delivery::class);
    }

    public function caller()
    {
        return $this->belongsTo(User::class, 'caller_id');
    }

    public function callee()
    {
        return $this->belongsTo(User::class, 'callee_id');
    }

    public function isOpen(): bool
    {
        return in_array($this->status, self::OPEN, true);
    }
}
