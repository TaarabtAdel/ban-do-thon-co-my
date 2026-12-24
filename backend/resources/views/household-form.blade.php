@extends('layout')
@php($landmark = $item->standalone && $item->landmark)
@section('title', $landmark ? 'Sửa địa điểm' : ($item->exists ? 'Sửa hộ dân' : 'Thêm hộ dân'))
@section('body')
@php($back = route('households.index', request()->only('q','page','zone','location')))
<a href="{{ $back }}">← Danh sách</a>
<h1 class="heading mt-2">@yield('title')</h1>
<div class="grid">
<section class="panel box">
<h2>{{ $landmark ? 'Thông tin địa điểm' : 'Thông tin hộ' }}</h2>
<form id="house-form" method="post" action="{{ $item->exists ? route('households.update', ['household' => $item] + request()->only('q','page','zone','location')) : route('households.store', request()->only('q','page','zone','location')) }}">
@csrf
@if($item->exists) @method('PUT') @endif
<label>{{ $landmark ? 'Tên địa điểm' : 'Tên chủ hộ' }}<input class="form-control" name="name" required maxlength="150" value="{{ old('name', $item->standalone && !$landmark ? '' : $item->name) }}"></label>
<label>Khu vực<input class="form-control" name="area" required value="{{ old('area', $item->area ?? auth()->user()->map->name) }}"></label>
<label>Đường<input class="form-control" name="road" value="{{ old('road', $item->road) }}"></label>
<label>Số nhà<input class="form-control" id="numbers" @readonly($landmark) name="numbers" placeholder="Ví dụ 12, 15" value="{{ old('numbers', implode(', ', $item->numbers ?? [])) }}">
@unless($landmark)<small>Phân cách bằng dấu phẩy. Để trống nếu chưa xác định vị trí.</small>@endunless</label>
<input type="hidden" name="shapes" id="shapes" value="{{ old('shapes', '[]') }}">
</form>
@if($item->standalone && !$landmark)<p>Nhập tên chủ hộ và lưu để gán thửa này cho hộ dân.</p>@endif
<p class="small text-muted">Mỗi số nhà có một hình riêng. Không được dùng số nhà đã thuộc hộ khác.</p>
</section>
@include('parcel-editor')
</div>
<div class="actions footer"><a class="btn btn-light" href="{{ $back }}">Hủy</a><button form="house-form" class="btn btn-success">{{ $item->exists ? 'Lưu thay đổi' : 'Lưu hộ dân' }}</button></div>
@endsection
