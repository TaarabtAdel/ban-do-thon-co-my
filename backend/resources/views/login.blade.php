@extends('layout')
@section('title', 'Đăng nhập')
@section('body')
<section class="panel sign-in">
<div class="brand"><span class="mark"><svg class="ico"><use href="#map"/></svg></span>Bản đồ thông minh</div>
<h1>Đăng nhập quản trị</h1>
<form method="post" action="/quan-tri/login">
@csrf
<label>Email<input class="form-control" type="email" name="email" value="{{ old('email') }}" autocomplete="username" required autofocus></label>
<label>Mật khẩu<input class="form-control" type="password" name="password" autocomplete="current-password" required></label>
<button class="btn btn-success btn-block mt-4">Đăng nhập</button>
</form>
</section>
@endsection
