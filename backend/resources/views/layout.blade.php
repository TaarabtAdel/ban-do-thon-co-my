<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>@yield('title', 'Quản lý hộ dân') · Bản đồ thông minh</title>
<link rel="stylesheet" href="/bootstrap.min.css">
<link rel="stylesheet" href="/admin.css?v={{ filemtime(public_path('admin.css')) }}">
</head>
<body class="{{ request()->routeIs('login') ? 'login' : '' }}">
<svg aria-hidden="true" width="0" height="0" style="position:absolute">
<defs>
<symbol id="pin" viewBox="0 0 24 24"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></symbol>
<symbol id="house" viewBox="0 0 24 24"><path d="m2 11 10-9 10 9M5 9v12h5v-7h4v7h5V9"/></symbol>
<symbol id="clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></symbol>
<symbol id="exit" viewBox="0 0 24 24"><path d="M10 4H4v16h6m-1-8h13m-5-5 5 5-5 5"/></symbol>
<symbol id="edit" viewBox="0 0 24 24"><path d="m4 16 13-13 4 4-13 13-5 1Zm10-10 4 4M13 21h8"/></symbol>
<symbol id="trash" viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></symbol>
<symbol id="search" viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></symbol>
<symbol id="plus" viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></symbol>
<symbol id="map" viewBox="0 0 24 24"><path d="m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17"/></symbol>
</defs>
</svg>
@if(!request()->routeIs('login'))
<header class="top"><div class="wrap bar">
<a class="brand" href="/quan-tri"><span class="mark"><svg class="ico"><use href="#map"/></svg></span>{{ auth()->user()->map->name }} <span class="brand-sub">Quản trị bản đồ</span></a>
<div class="account"><span class="avatar">{{ mb_strtoupper(mb_substr(auth()->user()->name,0,1)) }}</span>
<span>{{ auth()->user()->name }}</span>
<form method="post" action="/quan-tri/logout">@csrf<button class="logout" aria-label="Đăng xuất" title="Đăng xuất"><svg class="ico"><use href="#exit"/></svg><span>Đăng xuất</span></button></form>
</div>
</div></header>
@endif
<main class="wrap">
@if($errors->any())<p class="alert alert-danger" role="alert">{{ $errors->first() }}</p>@endif
@if(session('status'))<p class="alert alert-success" role="status">{{ session('status') }}</p>@endif
@yield('body')
</main>
</body>
</html>
