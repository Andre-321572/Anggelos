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
            $table->string('recipient_signature_path')->nullable()->after('pod_photo_path');
            $table->decimal('cod_amount', 10, 2)->default(0.00)->after('delivery_fee'); // Cash on Delivery amount collected
            $table->boolean('cod_collected')->default(false)->after('cod_amount');
            $table->integer('rating')->nullable()->after('status'); // 1 to 5 stars
            $table->text('review_comment')->nullable()->after('rating');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('deliveries', function (Blueprint $table) {
            $table->dropColumn(['recipient_signature_path', 'cod_amount', 'cod_collected', 'rating', 'review_comment']);
        });
    }
};
