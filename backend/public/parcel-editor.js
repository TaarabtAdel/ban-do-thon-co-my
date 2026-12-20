import { createEditorMap } from '/build/map/editor.js';

(() => {
  const el = id => document.getElementById(id);
  const numbers = el('numbers');
  const select = el('parcel-select');
  const field = el('shapes');
  const parcels = new Map(JSON.parse(el('parcel-data').textContent).map(p => [p.number, p]));
  const changes = new Map();
  try {
    for (const shape of JSON.parse(field.value)) changes.set(shape.number, shape.points);
  } catch {
    field.value = '[]';
  }

  const residents = new Map(Object.entries(JSON.parse(el('resident-data').textContent)).map(([n, label]) => [n, [label]]));
  const map = createEditorMap(parcels, residents, addCorner, (index, lngLat) => {
    const updated = points().slice();
    updated[index] = position(lngLat);
    changes.set(active(), updated);
    sync();
  });

  const active = () => select.value;
  const original = () => parcels.get(active());
  const points = () => changes.get(active()) ?? original()?.points ?? [];
  const list = () => [...new Set(numbers.value.split(/[,\s]+/).filter(Boolean))];
  const position = p => [Number(p.lng.toFixed(8)), Number(p.lat.toFixed(8))];

  function focus() {
    const coords = points().length ? points() : original()?.points;
    if (coords?.length) map.focus(coords);
  }

  function sync() {
    const keys = list();
    field.value = JSON.stringify(keys.filter(n => changes.has(n)).map(number => ({ number, points: changes.get(number) })));
    const coords = points();
    map.draw(active(), coords);
    el('coordinates').replaceChildren(...coords.map(xy => {
      const item = document.createElement('li');
      item.textContent = xy.join(', ');
      return item;
    }));
    const blocked = !active() || original()?.landmark;
    el('focus-house').disabled = !coords.length && !original();
    el('redraw').disabled = blocked || !coords.length;
    el('undo').disabled = blocked || !changes.has(active()) || !coords.length;
    el('restore').disabled = !changes.has(active());
    el('draw-status').textContent = !active() ? 'Bấm “+ Vẽ nhà mới” để dùng số gợi ý hoặc nhập số nhà.'
      : original()?.landmark ? 'Đây là địa điểm công cộng. Hãy chọn số nhà khác.'
      : coords.length > 4 ? 'Hình gốc có ' + coords.length + ' góc. Chọn “Vẽ lại” để thay bằng 4 góc.'
      : coords.length === 4 ? '4/4 góc · Đã khép kín. Kéo các góc để chỉnh.'
      : coords.length + '/4 góc · Chạm bản đồ để đặt góc ' + (coords.length + 1) + '.';
  }

  function render() {
    sync();
    map.corners(points().length > 4 || original()?.landmark ? [] : points());
  }

  function updateNumbers() {
    const prior = active();
    const keys = list();
    select.replaceChildren(...keys.map(n => new Option('Nhà số ' + n, n)));
    if (!keys.length) select.add(new Option('Chưa chọn nhà', ''));
    if (keys.includes(prior)) select.value = prior;
    render();
    if (prior !== active() && document.activeElement !== numbers) focus();
  }
  el('new-house').onclick = () => {
    const keys = list();
    const unfinished = keys.find(n => changes.has(n) && changes.get(n).length < 4);
    if (unfinished) {
      select.value = unfinished;
      render();
      el('draw-status').textContent = 'Hãy hoàn tất 4 góc nhà số ' + unfinished + ' trước khi vẽ thêm.';
      return;
    }
    let number = keys.find(n => !parcels.has(n) && !changes.has(n));
    if (!number) {
      const used = [...parcels.keys(), ...changes.keys(), ...keys].map(Number).filter(Number.isSafeInteger);
      number = String(Math.max(0, ...used) + 1);
      numbers.value = [...keys, number].join(', ');
      updateNumbers();
    }
    select.value = number;
    changes.set(number, []);
    render();
    el('draw-status').textContent = 'Nhà số ' + number + ' · Phóng to rồi chọn góc đầu tiên trên bản đồ.';
    el('parcel-map').scrollIntoView({ block: 'center' });
  };
  function addCorner(lngLat) {
    if (!active()) {
      el('draw-status').textContent = 'Chưa chọn nhà. Bấm “+ Vẽ nhà mới” trước khi đặt góc.';
      el('new-house').focus({ preventScroll: true });
      return;
    }
    if (original()?.landmark || points().length >= 4) return;
    changes.set(active(), [...points(), position(lngLat)]);
    render();
  }
  el('redraw').onclick = () => { changes.set(active(), []); render(); };
  el('undo').onclick = () => { changes.set(active(), points().slice(0, -1)); render(); };
  el('restore').onclick = () => { changes.delete(active()); render(); focus(); };
  el('focus-house').onclick = focus;
  select.onchange = () => { render(); focus(); };
  numbers.oninput = updateNumbers;
  numbers.onchange = focus;
  el('house-form').onsubmit = event => {
    const missing = list().find(n => changes.has(n) ? changes.get(n).length !== 4 : !parcels.has(n) || parcels.get(n).landmark);
    if (missing) {
      event.preventDefault();
      select.value = missing;
      render();
      el('draw-status').textContent = 'Chưa thể lưu nhà số ' + missing + '. Hãy chọn số hợp lệ và vẽ đủ 4 góc.';
      select.focus();
    }
  };
  updateNumbers();
})();
