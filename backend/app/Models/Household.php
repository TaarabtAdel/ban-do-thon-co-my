<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Household extends Model
{
    protected $fillable = ['name', 'area', 'road', 'numbers'];
    protected $casts = ['numbers' => 'array'];

    public function resolveRouteBindingQuery($query, $value, $field = null)
    {
        return parent::resolveRouteBindingQuery($query, $value, $field)
            ->where('map_id', auth()->user()?->map?->id);
    }
}
