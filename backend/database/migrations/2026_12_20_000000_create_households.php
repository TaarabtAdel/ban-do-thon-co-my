<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('households', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('area');
            $table->string('road')->nullable();
            $table->json('numbers');
            $table->timestamps();
        });
        Schema::table('users', fn (Blueprint $table) => $table->boolean('is_admin')->default(false));
    }

    public function down(): void
    {
        Schema::dropIfExists('households');
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('is_admin'));
    }
};
