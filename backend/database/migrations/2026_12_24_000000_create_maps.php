<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('maps', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->unique()->constrained();
            $table->string('slug')->unique();
            $table->string('name');
            $table->string('address');
            $table->json('center');
            $table->json('overview')->nullable();
            $table->timestamp('seeded_at')->nullable();
        });
        $id = DB::table('maps')->insertGetId([
            'slug' => 'comy-cuatung', 'name' => 'Cổ Mỹ',
            'address' => 'Thôn Cổ Mỹ, xã Cửa Tùng, tỉnh Quảng Trị',
            'center' => '[107.08575,17.007]', 'overview' => '[107.095371,17.017802]',
            'user_id' => DB::table('users')->where('is_admin', true)->where('email', 'admin@example.com')->value('id'),
        ]);
        $this->replaceTables($id);
        Schema::create('map_features', function (Blueprint $table) {
            $table->id();
            $table->foreignId('map_id')->constrained();
            $table->string('layer');
            $table->json('feature');
        });
    }

    public function down(): void
    {
        if (DB::table('maps')->count() > 1) {
            throw new RuntimeException('Không thể gộp dữ liệu nhiều thôn.');
        }
        Schema::drop('map_features');
        $this->replaceTables(null);
        Schema::drop('maps');
    }

    // Rebuild both tables to preserve existing edits while changing the parcel primary key.
    private function replaceTables(?int $mapId): void
    {
        foreach (['households', 'parcels'] as $name) {
            $households = $name === 'households';
            Schema::create('new_'.$name, function (Blueprint $table) use ($households, $mapId) {
                if ($households || $mapId !== null) {
                    $table->id();
                }
                if ($mapId !== null) {
                    $table->foreignId('map_id')->constrained();
                }
                if ($households) {
                    $table->string('name');
                    $table->string('area');
                    $table->string('road')->nullable();
                    $table->json('numbers');
                    $table->timestamps();
                } else {
                    $table->string('number', 32);
                    $table->boolean('landmark')->default(false);
                    $table->json('points');
                    if ($mapId !== null) {
                        $table->json('properties')->nullable();
                        $table->unique(['map_id', 'number']);
                    } else {
                        $table->primary('number');
                    }
                }
            });
            $columns = $households
                ? ['id', 'name', 'area', 'road', 'numbers', 'created_at', 'updated_at']
                : ['number', 'landmark', 'points'];
            $source = DB::table($name)->select($columns);
            if ($mapId !== null) {
                $columns[] = 'map_id';
                $source->selectRaw('? as map_id', [$mapId]);
            }
            DB::table('new_'.$name)->insertUsing($columns, $source);
            Schema::drop($name);
            Schema::rename('new_'.$name, $name);
        }
    }
};
