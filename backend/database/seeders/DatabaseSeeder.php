<?php

namespace Database\Seeders;

use App\Models\VillageMap;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class DatabaseSeeder extends Seeder
{
    private function read(string $file): array
    {
        $json = file_get_contents(__DIR__.'/comy-cuatung/'.$file);
        return json_decode(preg_replace('/^\xEF\xBB\xBF/', '', $json), true, 512, JSON_THROW_ON_ERROR);
    }

    public function run(): void
    {
        DB::transaction(function () {
            $map = VillageMap::where('slug', 'comy-cuatung')->lockForUpdate()->firstOrFail();
            if ($map->seeded_at) {
                return;
            }
            if (!$map->user_id) {
                $path = is_dir('/db') ? '/db/admin-password' : storage_path('app/admin-password');
                $password = is_file($path) ? trim(file_get_contents($path)) : Str::random(24);
                if (strlen($password) < 24 || !file_put_contents($path, $password.PHP_EOL) || !chmod($path, 0600)) {
                    throw new \RuntimeException('Không tạo được mật khẩu quản trị.');
                }
                $map->user_id = DB::table('users')->insertGetId([
                    'name' => $map->name, 'email' => 'admin@example.com',
                    'password' => Hash::make($password), 'is_admin' => true,
                ]);
            }

            $houses = [];
            $files = glob(__DIR__.'/comy-cuatung/Layer*.geojson');
            natsort($files);
            if (!$files) {
                throw new \RuntimeException('Thiếu dữ liệu thửa đất.');
            }
            foreach ($files as $file) {
                foreach ($this->read(basename($file))['features'] as $feature) {
                    $p = $feature['properties'];
                    $number = (string) ($p['HouseNumber'] ?? $p['Name']);
                    $parcel = $map->parcels()->firstOrNew(['number' => $number]);
                    if (!$parcel->exists) {
                        $ring = $feature['geometry']['coordinates'][0];
                        if ($ring[0] === end($ring)) {
                            array_pop($ring);
                        }
                        $parcel->points = array_map(fn ($xy) => [$xy[0], $xy[1]], $ring);
                        $parcel->landmark = !empty($p['standaloneLabel']);
                    }
                    if (!$parcel->landmark) {
                        $houses[$number] = trim($p['Name']);
                        $p['Name'] = $number;
                    }
                    $p['HouseNumber'] = $number;
                    $p['kind'] = match ($number) {
                        '442.1' => 'cemetery', '462.1' => 'field', default => null,
                    };
                    $parcel->properties = $p;
                    $parcel->save();
                }
            }
            foreach ($this->read('Gates.geojson')['features'] as $gate) {
                $map->features()->create(['layer' => 'gate', 'feature' => $gate]);
            }
            foreach ($this->read('co-my-lines.geojson')['coordinates'] as $coordinates) {
                $map->features()->create(['layer' => 'line', 'feature' => [
                    'type' => 'Feature', 'properties' => ['layer' => 'line'],
                    'geometry' => ['type' => 'LineString', 'coordinates' => $coordinates],
                ]]);
            }
            $map->features()->create(['layer' => 'pitch', 'feature' => $this->read('pitch.geojson')]);
            if (!$map->households()->exists()) {
                $this->seedHouseholds($map, $houses);
            }
            $map->seeded_at = now();
            $map->save();
        });
    }

    private function seedHouseholds(VillageMap $map, array $houses): void
    {
        foreach ($this->read('tan-an.json') as $street => $rows) {
            foreach ($rows as [$name, $numbers]) {
                $road = $street === 'unknown' ? null : (string) $street;
                $numbers = array_map('strval', $numbers);
                $map->households()->create(compact('name', 'numbers', 'road') + ['area' => 'Tân An']);
                foreach ($numbers as $number) {
                    if (($houses[$number] ?? null) === $name) {
                        unset($houses[$number]);
                    }
                }
            }
        }
        foreach ($houses as $number => $name) {
            if ($name !== '' && !is_numeric($name)) {
                $map->households()->create(['name' => preg_replace('/^Hộ\s*:\s*/iu', '', $name),
                    'numbers' => [(string) $number], 'area' => 'Cổ Mỹ']);
            }
        }
    }
}
