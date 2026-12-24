<?php

use App\Models\User;
use App\Models\VillageMap;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

Artisan::command('map:create {slug} {email}', function () {
    $input = [
        'slug' => $this->argument('slug'),
        'email' => $this->argument('email'),
        'name' => $this->ask('Tên thôn'),
        'address' => $this->ask('Địa chỉ đầy đủ'),
        'longitude' => $this->ask('Kinh độ tâm bản đồ'),
        'latitude' => $this->ask('Vĩ độ tâm bản đồ'),
        'password' => $this->secret('Mật khẩu (12–72 ký tự)'),
    ];
    $validator = Validator::make($input, [
        'slug' => ['required', 'max:100', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/D', 'not_in:api,quan-tri,build,storage', 'unique:maps'],
        'email' => 'required|email|max:255|unique:users',
        'name' => 'required|string|max:100',
        'address' => 'required|string|max:255',
        'longitude' => 'required|numeric|between:-180,180',
        'latitude' => 'required|numeric|between:-90,90',
        'password' => 'required|string|min:12|max:72',
    ]);
    if ($validator->fails()) {
        $this->error($validator->errors()->first());
        return 1;
    }

    DB::transaction(function () use ($input) {
        $user = new User;
        $user->name = $input['name'];
        $user->email = $input['email'];
        $user->password = $input['password'];
        $user->is_admin = true;
        $user->save();

        $map = new VillageMap;
        $map->slug = $input['slug'];
        $map->name = $input['name'];
        $map->address = $input['address'];
        $map->center = [(float) $input['longitude'], (float) $input['latitude']];
        $user->map()->save($map);
    });
    $this->info('Đã tạo bản đồ /'.$input['slug'].' và tài khoản quản trị.');
})->purpose('Tạo bản đồ và tài khoản riêng cho một thôn');
