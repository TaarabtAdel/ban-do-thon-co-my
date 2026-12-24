<?php

namespace App\Models;

use Illuminate\Validation\ValidationException;

final class Parcel
{
    public static function unassigned(VillageMap $map, array $plot): void
    {
        $map->households()->create($plot + [
            'name' => $plot['landmark'] ? ($plot['properties']['Name'] ?? $plot['number']) : 'Thửa chưa gán hộ',
            'area' => $map->name, 'standalone' => true,
        ]);
    }

    // The caller holds the map lock. Release old numbers before assigning a new order.
    public static function assign(VillageMap $map, Household $row, array $data, array $plots): void
    {
        $numbers = $data['numbers'];
        unset($data['numbers']);
        $previous = $row->numbers;
        if ($row->exists) {
            $row->additionalNumbers()->delete();
        }
        $map->households()->where('standalone', true)->where('landmark', false)
            ->whereIn('number', $numbers)->when($row->exists, fn ($q) => $q->whereKeyNot($row->id))->delete();
        $empty = ['number' => null, 'points' => null, 'properties' => null, 'landmark' => false, 'parcel_id' => null];
        $first = $numbers ? $plots[$numbers[0]] : [];
        $row->fill($data + ['standalone' => false] + $first + $empty)->save();
        foreach (array_slice($numbers, 1) as $number) {
            $map->households()->create($data + ['parent_id' => $row->id] + $plots[$number]);
        }
        foreach (array_diff($previous, $numbers) as $number) {
            if (isset($plots[$number])) {
                self::unassigned($map, $plots[$number]);
            }
        }
    }

    public static function validateCorners(array $points): void
    {
        $turns = [];
        for ($i = 0; $i < 4; $i++) {
            $a = $points[$i];
            $b = $points[($i + 1) % 4];
            $c = $points[($i + 2) % 4];
            $cross = ($b[0] - $a[0]) * ($c[1] - $a[1]) - ($b[1] - $a[1]) * ($c[0] - $a[0]);
            if (abs($cross) < 1e-14) {
                throw ValidationException::withMessages(['shapes' => 'Các góc phải khác nhau và không thẳng hàng.']);
            }
            $turns[] = $cross > 0;
        }
        if (count(array_filter($turns)) === 2) {
            throw ValidationException::withMessages(['shapes' => 'Các cạnh cắt nhau. Hãy chọn 4 góc theo thứ tự quanh nhà.']);
        }
    }
}
