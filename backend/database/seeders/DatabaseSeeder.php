<?php

namespace Database\Seeders;

use App\Models\Household;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function () {
            if (DB::table('users')->exists() || Household::exists()) {
                return;
            }
            $houses = Household::parcels();
            if (!$houses) {
                throw new \RuntimeException('Thiếu dữ liệu bản đồ');
            }
            $records = json_decode(file_get_contents('/tan-an.json'), true, 512, JSON_THROW_ON_ERROR);
            foreach ($records as $street => $rows) {
                foreach ($rows as [$name, $numbers]) {
                    $road = $street === 'unknown' ? null : (string) $street;
                    $numbers = array_map('strval', $numbers);
                    Household::create(compact('name', 'numbers', 'road') + ['area' => 'Tân An']);
                    foreach ($numbers as $number) {
                        if (($houses[$number] ?? null) === $name) {
                            unset($houses[$number]);
                        }
                    }
                }
            }
            foreach ($houses as $number => $name) {
                if ($name !== '' && !is_numeric($name)) {
                    Household::create(['name' => preg_replace('/^Hộ\s*:\s*/iu', '', $name),
                        'numbers' => [(string) $number], 'area' => 'Cổ Mỹ']);
                }
            }
            $password = is_file('/db/admin-password') ? trim(file_get_contents('/db/admin-password')) : Str::random(24);
            if (strlen($password) < 24) {
                throw new \RuntimeException('Mật khẩu khởi tạo không hợp lệ.');
            }
            DB::table('users')->insert(['name' => 'Admin', 'email' => 'admin@example.com',
                'password' => Hash::make($password), 'is_admin' => true]);
            if (!file_put_contents('/db/admin-password', $password.PHP_EOL)) {
                throw new \RuntimeException('Không lưu được mật khẩu');
            }
            chmod('/db/admin-password', 0600);
        });
    }
}
