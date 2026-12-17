<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('deliveries', function (Blueprint $table) {
            // Véhicule demandé par le client : seuls les livreurs de ce type reçoivent la course
            $table->string('vehicle_type')->default('Motorcycle')->after('parcel_weight_kg');

            // Paiement des frais de livraison, encaissés à l'arrivée
            $table->string('payment_method')->nullable()->after('cod_collected'); // cash, mixx, moov
            $table->string('payment_status')->default('unpaid')->after('payment_method'); // unpaid, pending, paid
            $table->timestamp('paid_at')->nullable()->after('payment_status');

            $table->index(['status', 'vehicle_type']);
        });

        // Tentatives de paiement Mobile Money via l'agrégateur (PayGate Global)
        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('delivery_id')->constrained('deliveries')->cascadeOnDelete();
            $table->string('provider')->default('paygate');
            $table->string('method'); // mixx, moov
            $table->string('phone_number');
            $table->unsignedInteger('amount'); // FCFA
            $table->string('identifier')->unique(); // Notre référence, transmise à l'agrégateur
            $table->string('tx_reference')->nullable()->index(); // Référence de l'agrégateur
            $table->string('payment_reference')->nullable(); // Référence de l'opérateur
            $table->string('status')->default('pending'); // pending, paid, failed, expired, cancelled
            $table->json('provider_response')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('payments');

        Schema::table('deliveries', function (Blueprint $table) {
            $table->dropIndex(['status', 'vehicle_type']);
            $table->dropColumn(['vehicle_type', 'payment_method', 'payment_status', 'paid_at']);
        });
    }
};
