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
        Schema::create('agencies', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->string('phone');
            $table->string('address')->nullable();
            $table->decimal('commission_rate', 5, 2)->default(10.00); // Commission % attribuée à l'agence
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::table('courier_profiles', function (Blueprint $table) {
            $table->foreignId('agency_id')->nullable()->after('user_id')->constrained('agencies')->onDelete('set null');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('courier_profiles', function (Blueprint $table) {
            $table->dropForeign(['agency_id']);
            $table->dropColumn('agency_id');
        });

        Schema::dropIfExists('agencies');
    }
};
