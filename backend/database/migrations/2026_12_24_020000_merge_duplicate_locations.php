<?php

use LegacyPlots\Parcel;
use LegacyPlots\VillageMap;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

require_once __DIR__.'/support/LegacyPlots.php';

return new class extends Migration {
    public function up(): void
    {
        DB::transaction(function () {
            foreach (VillageMap::lockForUpdate()->get() as $map) {
                $plots = $map->parcels();
                if ($plots->count() !== $plots->keyBy('number')->count()) {
                    throw new RuntimeException("Nhiều ranh giới cùng số trên bản đồ $map->slug.");
                }
                Parcel::distribute($map, $plots);
                $numbers = $map->households()->get(['numbers'])->flatMap(fn ($row) => $row->numbers);
                if ($numbers->duplicatesStrict()->isNotEmpty()
                    || $plots->keyBy('number')->all() != $map->parcels()->keyBy('number')->all()) {
                    throw new RuntimeException("Không thể gộp an toàn trên bản đồ $map->slug.");
                }
            }
        });
    }

    public function down(): void
    {
        // The previous schema accepts merged rows. Do not recreate duplicate numbers.
    }
};
