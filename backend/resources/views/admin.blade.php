@extends('layout')
@section('body')
@php($context = request()->only('q','zone','location','page'))
<div class="bar heading">
<h1>Hộ dân và địa điểm</h1>
<div class="actions">
<form action="{{ route('admin.backup') }}" method="post">
@csrf
<button class="btn btn-light" title="Tải dữ liệu hộ dân, thửa đất và các lớp của thôn">
<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>
Sao lưu SQL</button>
</form>
<a class="btn btn-success" href="{{ route('households.create', $context) }}"><svg class="ico"><use href="#plus"/></svg>Thêm hộ dân</a>
</div>
</div>
<nav class="metrics" aria-label="Lọc theo vị trí">
@foreach([['','house','Tất cả',$total],['mapped','pin','Đã định vị',$total-$missing],['missing','clock','Chưa định vị',$missing]] as [$key,$icon,$label,$count])
<a href="{{ route('households.index', request()->only('q','zone') + ($key ? ['location'=>$key] : [])) }}" class="panel metric {{ $icon }}" @if($location===$key) aria-current="page" @endif>
<span class="tile"><svg class="ico"><use href="#{{ $icon }}"/></svg></span>
<span>{{ $label }}<strong>{{ $count }}</strong></span>
</a>
@endforeach
</nav>
<section class="panel records">
<form class="filters" action="/quan-tri">
@if($location)<input type="hidden" name="location" value="{{ $location }}">@endif
<div class="searchbox"><svg class="ico"><use href="#search"/></svg>
<input class="form-control" type="search" name="q" value="{{ $q }}" placeholder="Tìm tên, số nhà hoặc địa điểm" aria-label="Tìm hộ"></div>
<select name="zone" class="custom-select" aria-label="Khu vực">
<option value="">Tất cả khu vực</option>
@foreach($zones as $area)<option value="{{ $area }}" @selected($zone===$area)>{{ $area }}</option>@endforeach
</select>
<button class="btn btn-light">Tìm kiếm</button>
@if($q!=='' || $zone!=='' || $location)<a href="/quan-tri">Đặt lại</a>@endif
</form>
<div class="list-head record"><span>Chủ hộ / địa điểm</span><span>Số nhà</span><span>Khu vực</span><span>Vị trí</span><span>Thao tác</span></div>
@forelse($rows as $row)
<article class="record">
<strong>{{ $row->name }}
@foreach([$row, ...$row->additionalNumbers] as $plot)
@if($plot['landmark'] && ($plot['properties']['Name'] ?? null) !== $row->name)
<small class="d-block text-muted">{{ $plot['properties']['Name'] ?? '' }}</small>
@endif
@endforeach
@if($row->standalone && $row->landmark)<small class="d-block text-muted">Địa điểm</small>@endif</strong>
<span class="numbers"><span class="mobile-only">Số nhà </span>{{ implode(', ', $row->numbers) ?: '—' }}</span>
<span class="zone">{{ $row->area }}@if($row->road)<small>Đường {{ $row->road }}</small>@endif</span>
<span class="state {{ $row->numbers ? 'located' : '' }}">{{ $row->numbers ? 'Đã định vị' : 'Chưa định vị' }}</span>
<form class="actions" method="post" action="{{ route('households.destroy', ['household' => $row] + $context) }}" data-name="{{ $row->name }}" data-warning="{{ $row->standalone ? 'Ranh giới này cũng sẽ bị xóa.' : 'Ranh giới nhà vẫn được giữ lại.' }}" onsubmit="return confirm('Xóa ' + this.dataset.name + '? ' + this.dataset.warning)">
@csrf @method('DELETE')
<a class="btn btn-sm" href="{{ route('households.edit', ['household' => $row] + $context) }}"><svg class="ico"><use href="#edit"/></svg>Sửa</a>
<button class="btn btn-sm remove" aria-label="Xóa {{ $row->name }}" title="Xóa"><svg class="ico"><use href="#trash"/></svg></button>
</form>
</article>
@empty
<div class="text-center p-5"><h2>Không tìm thấy kết quả</h2><a href="/quan-tri">Xem tất cả</a></div>
@endforelse
@if($rows->count())
<nav class="bar pages" aria-label="Phân trang">
<span>{{ $rows->firstItem() }}–{{ $rows->lastItem() }} trong {{ $rows->total() }} bản ghi</span>
<div class="actions">
@if($rows->previousPageUrl())<a class="btn btn-light btn-sm" href="{{ $rows->previousPageUrl() }}">← Trước</a>@endif
Trang {{ $rows->currentPage() }} / {{ $rows->lastPage() }}
@if($rows->nextPageUrl())<a class="btn btn-light btn-sm" href="{{ $rows->nextPageUrl() }}">Sau →</a>@endif
</div></nav>
@endif
</section>
@endsection
