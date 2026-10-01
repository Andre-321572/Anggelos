<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class MerchantApiKey extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'name',
        'api_key',
        'webhook_url',
        'webhook_secret',
        'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public static function generateKey(User $user, string $name, ?string $webhookUrl = null): self
    {
        return self::create([
            'user_id' => $user->id,
            'name' => $name,
            'api_key' => 'ang_live_' . Str::random(32),
            'webhook_url' => $webhookUrl,
            'webhook_secret' => 'whsec_' . Str::random(32),
            'is_active' => true,
        ]);
    }
}
