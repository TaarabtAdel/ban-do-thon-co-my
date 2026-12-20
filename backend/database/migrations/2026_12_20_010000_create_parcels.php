<?php

use App\Models\Parcel;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        $rows = [];
        foreach (glob('/data/Layer*.geojson') as $file) {
            $json = preg_replace('/^\xEF\xBB\xBF/', '', file_get_contents($file));
            foreach (json_decode($json, true, 512, JSON_THROW_ON_ERROR)['features'] as $feature) {
                if ($feature['geometry']['type'] !== 'Polygon') {
                    continue;
                }
                $p = $feature['properties'];
                $number = (string) ($p['HouseNumber'] ?? $p['Name']);
                $ring = $feature['geometry']['coordinates'][0];
                if ($ring[0] === end($ring)) {
                    array_pop($ring);
                }
                $rows[$number] = [
                    'number' => $number,
                    'landmark' => !empty($p['standaloneLabel']),
                    'points' => json_encode(array_map(fn ($xy) => [$xy[0], $xy[1]], $ring)),
                ];
            }
        }
        if (!$rows) {
            throw new RuntimeException('Thiếu dữ liệu GeoJSON');
        }
        Schema::create('parcels', function (Blueprint $table) {
            $table->string('number', 32)->primary();
            $table->boolean('landmark')->default(false);
            $table->json('points');
        });
        Parcel::insert(array_values($rows));
    }

    public function down(): void
    {
        Schema::dropIfExists('parcels');
    }
};
