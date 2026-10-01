<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'phone',
        'role',
        'avatar',
        'expo_push_token',
        'is_active',
        'password',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
        ];
    }

    public function courierProfile()
    {
        return $this->hasOne(CourierProfile::class);
    }

    public function clientDeliveries()
    {
        return $this->hasMany(Delivery::class, 'client_id');
    }

    public function courierDeliveries()
    {
        return $this->hasMany(Delivery::class, 'courier_id');
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function isCourier(): bool
    {
        return $this->role === 'courier';
    }

    public function isClient(): bool
    {
        return $this->role === 'client';
    }

    public function isApprovedCourier(): bool
    {
        return $this->isCourier() && $this->courierProfile && $this->courierProfile->status === 'approved';
    }
}
