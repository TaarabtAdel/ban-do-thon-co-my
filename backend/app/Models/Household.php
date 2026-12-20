<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Household extends Model
{
    protected $fillable = ['name', 'area', 'road', 'numbers'];
    protected $casts = ['numbers' => 'array'];

    public static function parcels(): array
    {
        $houses = [];
        foreach (glob('/data/Layer*.geojson') as $file) {
            $json = preg_replace('/^\xEF\xBB\xBF/', '', file_get_contents($file));
            foreach (json_decode($json, true, 512, JSON_THROW_ON_ERROR)['features'] as $feature) {
                $p = $feature['properties'];
                if ($feature['geometry']['type'] === 'Polygon' && empty($p['standaloneLabel'])) {
                    $houses[(string) ($p['HouseNumber'] ?? $p['Name'])] = trim($p['Name']);
                }
            }
        }
        return $houses;
    }
}
