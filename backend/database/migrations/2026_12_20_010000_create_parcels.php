<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('parcels', function (Blueprint $table) {
            $table->string('number', 32)->primary();
            $table->boolean('landmark')->default(false);
            $table->json('points');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('parcels');
    }
};
