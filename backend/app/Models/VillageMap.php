<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VillageMap extends Model
{
    protected $table = 'maps';
    public $timestamps = false;
    protected $casts = ['center' => 'array', 'overview' => 'array'];

    public function households()
    {
        return $this->hasMany(Household::class, 'map_id');
    }

    public function parcels()
    {
        return $this->households()->whereNotNull('points')->orderBy('id')
            ->get(Household::BOUNDARY)->map(fn ($row) => $row->only(Household::BOUNDARY));
    }

    public function features()
    {
        return $this->hasMany(MapFeature::class, 'map_id');
    }
}
