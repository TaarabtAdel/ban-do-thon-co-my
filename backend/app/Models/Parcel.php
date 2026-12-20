<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\ValidationException;

class Parcel extends Model
{
    protected $primaryKey = 'number';
    protected $keyType = 'string';
    public $incrementing = false;
    public $timestamps = false;
    protected $fillable = ['number', 'points'];
    protected $casts = ['points' => 'array', 'landmark' => 'boolean'];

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
