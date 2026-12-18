<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DeliveryMessage extends Model
{
    public const TEXT = 'text';
    public const VOICE = 'voice';
    public const CALL = 'call';

    protected $fillable = [
        'delivery_id',
        'sender_id',
        'type',
        'body',
        'audio_path',
        'audio_mime',
        'audio_token',
        'duration_seconds',
        'read_at',
    ];

    protected $hidden = ['audio_path', 'audio_token'];

    protected $casts = [
        'duration_seconds' => 'integer',
        'read_at' => 'datetime',
    ];

    public function delivery()
    {
        return $this->belongsTo(Delivery::class);
    }

    public function sender()
    {
        return $this->belongsTo(User::class, 'sender_id');
    }
}
