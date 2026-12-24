<section class="panel box editor">
<h2>Ranh giới nhà</h2>
<link rel="stylesheet" href="/build/map/editor.css">
<div class="bar my-3">
<button type="button" id="new-house" class="btn btn-success">+ Vẽ nhà mới</button>
<select id="parcel-select" aria-label="Nhà cần vẽ" class="custom-select w-auto"></select>
<div class="actions tools">
<button type="button" id="perspective" class="btn btn-outline-primary btn-sm">Xem 2D</button>
<button type="button" id="focus-house" class="btn btn-outline-secondary btn-sm">Đến nhà</button>
<button type="button" id="redraw" class="btn btn-outline-primary btn-sm">Vẽ lại</button>
<button type="button" id="undo" class="btn btn-outline-secondary btn-sm">Lùi 1 điểm</button>
<button type="button" id="restore" class="btn btn-outline-secondary btn-sm">Khôi phục</button>
</div>
</div>
<p id="map-warning" role="alert" class="alert alert-warning" hidden></p>
<div id="parcel-map" data-slug="{{ auth()->user()->map->slug }}" data-center='@json(auth()->user()->map->center)'  aria-label="Bản đồ vẽ bốn góc nhà"></div>
<div id="draw-status" role="status" class="mt-2 font-weight-bold"></div>
<small>Chọn 4 góc theo thứ tự quanh nhà. Kéo từng chấm để chỉnh vị trí. Dùng con lăn hoặc hai ngón tay để phóng to.</small>
<details><summary class="small">Tọa độ các góc (kinh độ, vĩ độ)</summary><ol id="coordinates" class="small"></ol></details>
<script id="parcel-data" type="application/json">@json($parcels)</script>
<script id="resident-data" type="application/json">@json($residents)</script>
<script type="module">
import('/parcel-editor.js?v={{ filemtime(public_path('parcel-editor.js')) }}').catch(error => {
  console.error(error);
  const warning = document.getElementById('map-warning');
  warning.textContent = 'Không mở được bản đồ. Hãy kiểm tra WebGL và tải lại trang.';
  warning.hidden = false;
  document.querySelectorAll('.editor button, #parcel-select').forEach(control => control.disabled = true);
});
</script>
</section>
