<?php

use App\Models\VillageMap;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/', function (Request $request) {
    $slug = $request->query('slug');
    if (!is_string($slug) || !preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D', $slug)) {
        return response()->json(['message' => 'Slug bản đồ không hợp lệ.'], 422);
    }
    $map = VillageMap::where('slug', $slug)->first();
    if (!$map) {
        return response()->json(['message' => 'Không tìm thấy bản đồ.'], 404);
    }
    $layers = $map->features()->orderBy('id')->get()->groupBy('layer');
    $features = fn ($layer) => $layers->get($layer, collect())->pluck('feature');

    return response()->json([
        'map' => $map->only(['slug', 'name', 'address', 'center', 'overview']) + [
            'url' => rtrim(config('app.map_origin'), '/').'/'.$map->slug,
        ],
        'households' => $map->households()->where('standalone', false)->whereNull('parent_id')->with('additionalNumbers:id,parent_id,number')
            ->orderBy('id')->get(['id', 'name', 'number', 'road', 'area'])
            ->map(fn ($row) => $row->only(['name', 'numbers', 'road', 'area'])),
        'parcels' => $map->parcels()->map(fn ($plot) => Illuminate\Support\Arr::except($plot, ['parcel_id'])),
        'gates' => $features('gate'),
        'qrPoints' => $features('qr'),
        'lines' => ['type' => 'FeatureCollection', 'features' => $features('line')],
        'pitch' => $features('pitch')->first(),
    ])->header('Cache-Control', 'no-store');
});
