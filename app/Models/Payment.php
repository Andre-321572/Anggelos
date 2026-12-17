<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Payment extends Model
{
    use HasFactory;

    protected $fillable = [
        'delivery_id',
        'provider',
        'method',
        'phone_number',
        'amount',
        'identifier',
        'tx_reference',
        'payment_reference',
        'status',
        'provider_response',
        'paid_at',
    ];

    protected $hidden = [
        'provider_response',
    ];

    protected $casts = [
        'amount' => 'integer',
        'provider_response' => 'array',
        'paid_at' => 'datetime',
    ];

    public function delivery()
    {
        return $this->belongsTo(Delivery::class);
    }
}
