<?php

use LegacyPlots\Parcel;
use LegacyPlots\VillageMap;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

require_once __DIR__.'/support/LegacyPlots.php';

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasColumn('households', 'plots')) {
            Schema::table('households', function (Blueprint $table) {
                $table->json('plots')->nullable();
                $table->boolean('standalone')->default(false);
            });
        }
        if (!Schema::hasTable('parcels')) {
            return;
        }
        DB::transaction(function () {
            foreach (VillageMap::lockForUpdate()->get() as $map) {
                $map->households()->where('standalone', true)->delete();
                $plots = DB::table('parcels')->where('map_id', $map->id)->orderBy('id')->get()
                    ->map(fn ($p) => [
                        'id' => $p->id, 'number' => $p->number, 'landmark' => (bool) $p->landmark,
                        'points' => json_decode($p->points, true, 512, JSON_THROW_ON_ERROR),
                        'properties' => json_decode($p->properties ?? 'null', true, 512, JSON_THROW_ON_ERROR),
                    ]);
                Parcel::distribute($map, $plots);
                if ($map->parcels()->keyBy('number')->sortKeys()->toArray() != $plots->keyBy('number')->sortKeys()->toArray()) {
                    throw new RuntimeException('Dữ liệu ranh giới không khớp sau khi gộp.');
                }
            }
        });
        Schema::drop('parcels');
    }

    public function down(): void
    {
        Schema::create('parcels', function (Blueprint $table) {
            $table->id();
            $table->foreignId('map_id')->constrained();
            $table->string('number', 32);
            $table->boolean('landmark')->default(false);
            $table->json('points');
            $table->json('properties')->nullable();
            $table->unique(['map_id', 'number']);
        });
        DB::transaction(function () {
            $rows = [];
            foreach (VillageMap::all() as $map) {
                foreach ($map->parcels() as $plot) {
                    $plot['map_id'] = $map->id;
                    $plot['points'] = json_encode($plot['points'], JSON_THROW_ON_ERROR);
                    if ($plot['properties'] !== null) {
                        $plot['properties'] = json_encode($plot['properties'], JSON_THROW_ON_ERROR);
                    }
                    $rows[] = $plot;
                }
            }
            foreach (collect($rows)->sortByDesc('id') as $row) {
                DB::table('parcels')->insert($row);
            }
            DB::table('households')->where('standalone', true)->delete();
        });
        Schema::table('households', fn (Blueprint $table) => $table->dropColumn(['plots', 'standalone']));
    }
};
