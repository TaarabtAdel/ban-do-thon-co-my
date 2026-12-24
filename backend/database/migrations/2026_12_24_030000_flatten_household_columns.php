<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasColumn('households', 'number')) {
            Schema::table('households', function (Blueprint $table) {
                $table->string('number', 32)->nullable();
                $table->boolean('landmark')->default(false);
                $table->json('points')->nullable();
                $table->json('properties')->nullable();
                $table->unsignedBigInteger('parcel_id')->nullable();
                $table->unsignedBigInteger('parent_id')->nullable()->index();
                $table->unique(['map_id', 'number']);
            });
        }
        if (!Schema::hasColumn('households', 'numbers')) {
            return;
        }
        DB::transaction(function () {
            foreach (DB::table('households')->whereNull('parent_id')->lockForUpdate()->get() as $row) {
                $numbers = json_decode($row->numbers, true, 512, JSON_THROW_ON_ERROR);
                $plots = collect(json_decode($row->plots ?? '[]', true, 512, JSON_THROW_ON_ERROR))->keyBy('number');
                if ($plots->keys()->diff($numbers)->isNotEmpty()) {
                    throw new RuntimeException("Ranh giới không khớp với hộ $row->id.");
                }
                foreach ($numbers as $i => $number) {
                    $plot = $plots->get($number);
                    $fields = [
                        'number' => $number, 'parcel_id' => $plot['id'] ?? null,
                        'landmark' => $plot['landmark'] ?? false,
                        'points' => isset($plot['points']) ? json_encode($plot['points'], JSON_THROW_ON_ERROR) : null,
                        'properties' => isset($plot['properties']) ? json_encode($plot['properties'], JSON_THROW_ON_ERROR) : null,
                    ];
                    if (!$i) {
                        DB::table('households')->where('id', $row->id)->update($fields);
                    } else {
                        DB::table('households')->updateOrInsert(['parent_id' => $row->id, 'number' => $number],
                            $fields + ['map_id' => $row->map_id, 'name' => $row->name, 'road' => $row->road,
                                'area' => $row->area, 'numbers' => '[]', 'created_at' => $row->created_at,
                                'updated_at' => $row->updated_at]);
                    }
                }
            }
        });
        Schema::table('households', fn (Blueprint $table) => $table->dropColumn(['numbers', 'plots']));
    }

    public function down(): void
    {
        Schema::table('households', function (Blueprint $table) {
            $table->json('numbers')->nullable();
            $table->json('plots')->nullable();
        });
        DB::transaction(function () {
            $rows = DB::table('households')->orderBy('id')->get()->groupBy(fn ($row) => $row->parent_id ?? $row->id);
            foreach ($rows as $id => $group) {
                $plots = [];
                foreach ($group as $row) {
                    if ($row->points !== null) {
                        $plots[] = ['number' => $row->number, 'landmark' => (bool) $row->landmark,
                            'points' => json_decode($row->points, true, 512, JSON_THROW_ON_ERROR),
                            'properties' => json_decode($row->properties ?? 'null', true, 512, JSON_THROW_ON_ERROR)]
                            + ($row->parcel_id === null ? [] : ['id' => $row->parcel_id]);
                    }
                }
                DB::table('households')->where('id', $id)->update([
                    'numbers' => $group->pluck('number')->reject(fn ($n) => $n === null)->values()->toJson(),
                    'plots' => json_encode($plots, JSON_THROW_ON_ERROR),
                ]);
            }
            DB::table('households')->whereNotNull('parent_id')->delete();
        });
        Schema::table('households', function (Blueprint $table) {
            $table->dropUnique(['map_id', 'number']);
            $table->dropIndex(['parent_id']);
            $table->dropColumn(['number', 'landmark', 'points', 'properties', 'parcel_id', 'parent_id']);
        });
    }
};
