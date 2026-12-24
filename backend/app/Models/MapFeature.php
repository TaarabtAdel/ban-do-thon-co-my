<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MapFeature extends Model
{
    public $timestamps = false;
    protected $fillable = ['layer', 'feature'];
    protected $casts = ['feature' => 'array'];
}
