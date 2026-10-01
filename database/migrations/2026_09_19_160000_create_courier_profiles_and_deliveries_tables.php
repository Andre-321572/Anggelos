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
        Schema::create('courier_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->onDelete('cascade');
            $table->string('id_card_type')->default('CNI');
            $table->string('id_card_number')->nullable();
            $table->string('id_card_recto_path')->nullable();
            $table->string('id_card_verso_path')->nullable();
            $table->string('id_card_image_path')->nullable();
            $table->string('vehicle_type')->default('Motorcycle');
            $table->string('vehicle_plate')->nullable();
            $table->string('vehicle_plate_photo_path')->nullable();
            $table->string('vehicle_photo_path');
            $table->enum('status', ['pending', 'approved', 'rejected'])->default('pending');
            $table->text('rejection_reason')->nullable();
            $table->decimal('balance', 10, 2)->default(0.00);
            $table->decimal('cash_on_hand', 10, 2)->default(0.00);
            $table->string('mobile_money_provider')->nullable();
            $table->string('mobile_money_number')->nullable();
            $table->boolean('is_online')->default(false);
            $table->decimal('current_latitude', 10, 7)->nullable();
            $table->decimal('current_longitude', 10, 7)->nullable();
            $table->timestamp('last_location_updated_at')->nullable();
            $table->timestamps();
        });

        Schema::create('deliveries', function (Blueprint $table) {
            $table->id();
            $table->string('tracking_code')->unique();
            $table->string('otp_code', 6)->nullable();
            $table->foreignId('client_id')->constrained('users')->onDelete('cascade');
            $table->foreignId('courier_id')->nullable()->constrained('users')->onDelete('set null');
            $table->string('pickup_address');
            $table->decimal('pickup_latitude', 10, 7);
            $table->decimal('pickup_longitude', 10, 7);
            $table->string('dropoff_address');
            $table->decimal('dropoff_latitude', 10, 7);
            $table->decimal('dropoff_longitude', 10, 7);
            $table->string('recipient_name');
            $table->string('recipient_phone');
            $table->text('parcel_description')->nullable();
            $table->decimal('parcel_weight_kg', 8, 2)->nullable()->default(1.00);
            $table->decimal('delivery_fee', 10, 2)->default(2500.00);
            $table->decimal('courier_earnings', 10, 2)->default(0.00);
            $table->decimal('platform_fee', 10, 2)->default(0.00);
            $table->string('pod_photo_path')->nullable();
            $table->enum('status', ['pending', 'accepted', 'picked_up', 'in_transit', 'delivered', 'cancelled'])->default('pending');
            $table->timestamp('pickup_at')->nullable();
            $table->timestamp('delivered_at')->nullable();
            $table->timestamps();
        });

        Schema::create('delivery_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('delivery_id')->constrained('deliveries')->onDelete('cascade');
            $table->string('status');
            $table->text('note')->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->timestamps();
        });

        Schema::create('payout_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('courier_id')->constrained('users')->onDelete('cascade');
            $table->decimal('amount', 10, 2);
            $table->string('provider'); // T-Money, Flooz, Wave, Orange Money
            $table->string('phone_number');
            $table->enum('status', ['pending', 'approved', 'rejected'])->default('pending');
            $table->text('rejection_reason')->nullable();
            $table->timestamp('processed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('disputes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('delivery_id')->constrained('deliveries')->onDelete('cascade');
            $table->foreignId('user_id')->constrained('users')->onDelete('cascade');
            $table->string('issue_type');
            $table->text('description');
            $table->enum('status', ['open', 'resolved', 'dismissed'])->default('open');
            $table->text('resolution_notes')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('disputes');
        Schema::dropIfExists('payout_requests');
        Schema::dropIfExists('delivery_logs');
        Schema::dropIfExists('deliveries');
        Schema::dropIfExists('courier_profiles');
    }
};
