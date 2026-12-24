<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Household extends Model
{
    public const BOUNDARY = ['number', 'landmark', 'points', 'properties', 'parcel_id'];

    protected $fillable = ['name', 'area', 'road', 'standalone', 'parent_id', ...self::BOUNDARY];
    protected $casts = ['points' => 'array', 'properties' => 'array', 'landmark' => 'boolean', 'standalone' => 'boolean'];

    public function additionalNumbers()
    {
        return $this->hasMany(self::class, 'parent_id')->orderBy('id');
    }

    public function getNumbersAttribute(): array
    {
        if ($this->number === null) {
            return [];
        }
        return [$this->number, ...$this->additionalNumbers->pluck('number')->all()];
    }

    public function resolveRouteBindingQuery($query, $value, $field = null)
    {
        return parent::resolveRouteBindingQuery($query, $value, $field)
            ->whereNull('parent_id')->where('map_id', auth()->user()?->map?->id);
    }
}
