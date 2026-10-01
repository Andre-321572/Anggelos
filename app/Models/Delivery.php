<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Delivery extends Model
{
    use HasFactory;

    protected $fillable = [
        'tracking_code',
        'merchant_reference',
        'batch_code',
        'otp_code',
        'client_id',
        'courier_id',
        'pickup_address',
        'pickup_latitude',
        'pickup_longitude',
        'dropoff_address',
        'dropoff_latitude',
        'dropoff_longitude',
        'recipient_name',
        'recipient_phone',
        'parcel_description',
        'parcel_weight_kg',
        'delivery_fee',
        'courier_earnings',
        'platform_fee',
        'pod_photo_path',
        'recipient_signature_path',
        'webhook_url',
        'cod_amount',
        'cod_collected',
        'rating',
        'review_comment',
        'status',
        'pickup_at',
        'delivered_at',
    ];

    protected $casts = [
        'pickup_latitude' => 'float',
        'pickup_longitude' => 'float',
        'dropoff_latitude' => 'float',
        'dropoff_longitude' => 'float',
        'parcel_weight_kg' => 'float',
        'delivery_fee' => 'float',
        'cod_amount' => 'float',
        'cod_collected' => 'boolean',
        'rating' => 'integer',
        'pickup_at' => 'datetime',
        'delivered_at' => 'datetime',
    ];

    public function client()
    {
        return $this->belongsTo(User::class, 'client_id');
    }

    public function courier()
    {
        return $this->belongsTo(User::class, 'courier_id');
    }

    public function logs()
    {
        return $this->hasMany(DeliveryLog::class);
    }
}
