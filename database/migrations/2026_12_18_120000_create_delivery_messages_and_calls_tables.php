<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Discussion entre le livreur et le client qui a commandé : messages écrits,
 * notes vocales, journal des appels, et appels audio dans l'application
 * (mise en relation WebRTC des deux téléphones via le serveur).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('delivery_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('delivery_id')->constrained()->cascadeOnDelete();
            $table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();
            $table->string('type', 10)->default('text'); // text, voice, call
            $table->text('body')->nullable();
            $table->string('audio_path')->nullable();
            $table->string('audio_mime', 40)->nullable();
            $table->string('audio_token', 64)->nullable();
            $table->unsignedInteger('duration_seconds')->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamps();

            $table->index(['delivery_id', 'id']);
        });

        Schema::create('delivery_calls', function (Blueprint $table) {
            $table->id();
            $table->foreignId('delivery_id')->constrained()->cascadeOnDelete();
            $table->foreignId('caller_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('callee_id')->constrained('users')->cascadeOnDelete();
            // ringing, active, ended, declined, missed, cancelled
            $table->string('status', 12)->default('ringing');
            $table->longText('offer')->nullable();
            $table->longText('answer')->nullable();
            $table->timestamp('answered_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->timestamp('caller_seen_at')->nullable();
            $table->timestamp('callee_seen_at')->nullable();
            $table->timestamps();

            $table->index(['callee_id', 'status']);
            $table->index(['delivery_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('delivery_calls');
        Schema::dropIfExists('delivery_messages');
    }
};
