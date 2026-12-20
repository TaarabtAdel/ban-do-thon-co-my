<?php

use App\Models\Household;
use App\Models\Parcel;
use Illuminate\Support\Facades\Route;

Route::get('/households', function () {
    $households = Household::orderBy('id')->get(['name', 'numbers', 'road', 'area']);
    if (!request()->boolean('map')) {
        return $households;
    }
    return ['households' => $households, 'parcels' => Parcel::where('landmark', false)->get(['number', 'points'])];
});
