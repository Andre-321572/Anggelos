<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CourierProfile extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'agency_id',
        'id_card_type',
        'id_card_number',
        'id_card_recto_path',
        'id_card_verso_path',
        'id_card_image_path',
        'vehicle_type',
        'vehicle_plate',
        'vehicle_plate_photo_path',
        'vehicle_photo_path',
        'status',
        'rejection_reason',
        'balance',
        'cash_on_hand',
        'mobile_money_provider',
        'mobile_money_number',
        'is_online',
        'current_latitude',
        'current_longitude',
        'last_location_updated_at',
    ];

    protected $casts = [
        'is_online' => 'boolean',
        'current_latitude' => 'float',
        'current_longitude' => 'float',
        'last_location_updated_at' => 'datetime',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function agency()
    {
        return $this->belongsTo(Agency::class);
    }
}
