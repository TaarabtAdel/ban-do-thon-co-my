<?php

namespace LegacyPlots;

use Illuminate\Database\Eloquent\Model;

class Household extends Model
{
    protected $guarded = [];
    protected $casts = ['numbers' => 'array', 'plots' => 'array', 'standalone' => 'boolean'];
}

class VillageMap extends Model
{
    protected $table = 'maps';

    public function households()
    {
        return $this->hasMany(Household::class, 'map_id');
    }

    public function parcels()
    {
        return $this->households()->get(['plots'])->flatMap(fn ($row) => $row->plots ?? []);
    }
}


use Illuminate\Validation\ValidationException;

final class Parcel
{
    // Attach each boundary to its household, keeping only unclaimed plots separate.
    public static function distribute(VillageMap $map, iterable $plots): void
    {
        $remaining = collect($plots)->keyBy('number');
        $claimed = [];
        foreach ($map->households()->where('standalone', false)->orderBy('id')->get() as $row) {
            $owned = [];
            foreach ($row->numbers as $number) {
                if (isset($claimed[$number])) {
                    throw ValidationException::withMessages(['numbers' => "Số nhà $number đã thuộc hộ ".$claimed[$number].'.']);
                }
                $claimed[$number] = $row->name;
                if ($remaining->has($number)) {
                    $owned[] = $remaining->pull($number);
                }
            }
            if ($row->plots != $owned) {
                Household::withoutTimestamps(fn () => $row->update(['plots' => $owned]));
            }
        }
        foreach ($map->households()->where('standalone', true)->get() as $row) {
            $plot = $remaining->pull($row->numbers[0]);
            if (!$plot) {
                $row->delete();
            } elseif ($row->plots != [$plot]) {
                $row->update(['plots' => [$plot]]);
            }
        }
        foreach ($remaining as $plot) {
            $map->households()->create([
                'name' => $plot['landmark'] ? ($plot['properties']['Name'] ?? $plot['number']) : 'Thửa chưa gán hộ',
                'area' => $map->name, 'numbers' => [$plot['number']],
                'standalone' => true, 'plots' => [$plot],
            ]);
        }
    }

}
