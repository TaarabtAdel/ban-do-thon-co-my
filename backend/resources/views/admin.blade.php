@extends('layout')
@section('body')
@php($context = request()->only('q','zone','location','page'))
<div class="bar heading">
<h1>Quản lý hộ dân</h1>
<div class="actions">
<form action="{{ route('admin.backup') }}" method="post">
@csrf
<button class="btn btn-light" title="Tải toàn bộ cơ sở dữ liệu MySQL, gồm cả tài khoản quản trị">
<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>
Sao lưu SQL</button>
</form>
<a class="btn btn-success" href="{{ route('households.create', $context) }}"><svg class="ico"><use href="#plus"/></svg>Thêm hộ dân</a>
</div>
</div>
<nav class="metrics" aria-label="Lọc theo vị trí">
@foreach([['','house','Tất cả hộ dân',$total],['mapped','pin','Đã định vị',$total-$missing],['missing','clock','Chưa định vị',$missing]] as [$key,$icon,$label,$count])
<a href="{{ route('households.index', request()->only('q','zone') + ($key ? ['location'=>$key] : [])) }}" class="panel metric {{ $icon }}" @if($location===$key) aria-current="page" @endif>
<span class="tile"><svg class="ico"><use href="#{{ $icon }}"/></svg></span>
<span>{{ $label }}<strong>{{ $count }}</strong></span>
</a>
@endforeach
</nav>
<section class="panel records">
<form class="filters" action="/admin">
@if($location)<input type="hidden" name="location" value="{{ $location }}">@endif
<div class="searchbox"><svg class="ico"><use href="#search"/></svg>
<input class="form-control" type="search" name="q" value="{{ $q }}" placeholder="Tìm theo tên chủ hộ hoặc số nhà" aria-label="Tìm hộ"></div>
<select name="zone" class="custom-select" aria-label="Khu vực">
<option value="">Tất cả khu vực</option>
@foreach($zones as $area)<option value="{{ $area }}" @selected($zone===$area)>{{ $area }}</option>@endforeach
</select>
<button class="btn btn-light">Tìm kiếm</button>
@if($q!=='' || $zone!=='' || $location)<a href="/admin">Đặt lại</a>@endif
</form>
<div class="list-head record"><span>Chủ hộ</span><span>Số nhà</span><span>Khu vực</span><span>Vị trí</span><span>Thao tác</span></div>
@forelse($rows as $row)
<article class="record">
<strong>{{ $row->name }}</strong>
<span class="numbers"><span class="mobile-only">Số nhà </span>{{ implode(', ', $row->numbers) ?: '—' }}</span>
<span class="zone">{{ $row->area }}@if($row->road)<small>Đường {{ $row->road }}</small>@endif</span>
<span class="state {{ $row->numbers ? 'located' : '' }}">{{ $row->numbers ? 'Đã định vị' : 'Chưa định vị' }}</span>
<form class="actions" method="post" action="{{ route('households.destroy', ['household' => $row] + $context) }}" data-name="{{ $row->name }}" onsubmit="return confirm('Xóa hộ ' + this.dataset.name + '? Ranh giới nhà vẫn được giữ lại.')">
@csrf @method('DELETE')
<a class="btn btn-sm" href="{{ route('households.edit', ['household' => $row] + $context) }}"><svg class="ico"><use href="#edit"/></svg>Sửa</a>
<button class="btn btn-sm remove" aria-label="Xóa hộ {{ $row->name }}" title="Xóa hộ dân"><svg class="ico"><use href="#trash"/></svg></button>
</form>
</article>
@empty
<div class="text-center p-5"><h2>Không tìm thấy hộ dân</h2><a href="/admin">Xem tất cả hộ dân</a></div>
@endforelse
@if($rows->count())
<nav class="bar pages" aria-label="Phân trang">
<span>{{ $rows->firstItem() }}–{{ $rows->lastItem() }} trong {{ $rows->total() }} hộ dân</span>
<div class="actions">
@if($rows->previousPageUrl())<a class="btn btn-light btn-sm" href="{{ $rows->previousPageUrl() }}">← Trước</a>@endif
Trang {{ $rows->currentPage() }} / {{ $rows->lastPage() }}
@if($rows->nextPageUrl())<a class="btn btn-light btn-sm" href="{{ $rows->nextPageUrl() }}">Sau →</a>@endif
</div></nav>
@endif
</section>
@endsection
