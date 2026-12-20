import * as gl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MAP_STYLE, addPlaceLayersToMap } from './placeLayers.js';
import { addVillage, setVillage } from './village.js';
import { withHouseLabel } from './houseLabels.js';

export function createEditorMap(parcels, residents, onClick, onDrag) {
  const container = document.getElementById('parcel-map');
  const toggle = document.getElementById('perspective');
  const warning = document.getElementById('map-warning');
  const warn = text => { warning.hidden = false; warning.textContent = text; };
  const data = fetch('/build/map/village.json').then(r => r.json()).catch(() => {
    warn('Không tải được lớp cổng và đường thôn.');
    return { landmarks: {}, gates: [], lines: { type: 'FeatureCollection', features: [] } };
  });
  gl.setWorkerUrl('/build/map/worker.js');
  const map = new gl.Map({
    container, style: MAP_STYLE, center: [107.08575, 17.007], zoom: 15,
    minZoom: 12, maxZoom: 22, pitch: 55, maxPitch: 70,
    doubleClickZoom: false, attributionControl: { compact: true },
  });
  map.addControl(new gl.NavigationControl({ visualizePitch: true }));
  map.addControl(new gl.ScaleControl({ unit: 'metric' }));
  new ResizeObserver(() => map.resize()).observe(container);
  map.on('click', event => onClick(event.lngLat));
  map.on('pitch', () => { toggle.textContent = map.getPitch() > 1 ? 'Xem 2D' : 'Xem 3D'; });
  toggle.onclick = () => map.easeTo({ pitch: map.getPitch() > 1 ? 0 : 55, bearing: 0, duration: 400 });

  let draft = { type: 'FeatureCollection', features: [] };
  let current = '';
  const markers = [];
  let ready = false;
  let fallback = false;
  function offline() {
    if (ready || fallback || map.isStyleLoaded()) return;
    fallback = true;
    warn('Không tải được nền MapTiler. Đang hiển thị ranh giới và mô hình thôn trên nền đơn sắc.');
    map.setStyle({ version: 8, sources: {}, layers: [
      { id: 'Background', type: 'background', paint: { 'background-color': '#cedca6' } }
    ] });
  }
  const timeout = setTimeout(offline, 12000);
  map.on('error', e => {
    if (!map.getStyle()?.layers?.length) offline();
    else console.warn(e.error);
  });

  function showSelection() {
    if (!ready) return;
    const filter = ['!=', ['get', 'number'], current];
    for (const layer of ['house-labels', 'houses-markers']) map.setFilter(layer, filter);
    map.getSource('draft').setData(draft);
  }

  map.once('load', async () => {
    clearTimeout(timeout);
    const { landmarks, gates, lines } = await data;
    const lots = [...parcels.values()].map(({ number, points, landmark }, index) => withHouseLabel({
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [[...points, points[0]]] },
      properties: { HouseNumber: number, Name: landmarks[number] || number, standaloneLabel: landmark },
    }, index, { residents, managed: true }));
    addPlaceLayersToMap(map, lots, gates);
    addVillage(map, lots, lines);
    setVillage(map, true);
    map.addSource('draft', { type: 'geojson', data: draft, maxzoom: 22, tolerance: 0 });
    map.addLayer({ id: 'draft-fill', type: 'fill', source: 'draft',
      filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#08bfaa', 'fill-opacity': 0.36 } });
    map.addLayer({ id: 'draft-border', type: 'line', source: 'draft',
      paint: { 'line-color': '#fff', 'line-width': 6 } });
    map.addLayer({ id: 'draft-line', type: 'line', source: 'draft',
      paint: { 'line-color': '#006755', 'line-width': 3 } });
    ready = true;
    showSelection();
  });

  return {
    focus(coords) {
      const bounds = coords.reduce((b, xy) => b.extend(xy), new gl.LngLatBounds());
      map.fitBounds(bounds, { padding: 58, maxZoom: 20, pitch: 0, bearing: 0, animate: false });
    },
    draw(number, coords) {
      const geometry = coords.length >= 4
        ? { type: 'Polygon', coordinates: [[...coords, coords[0]]] }
        : { type: 'LineString', coordinates: coords };
      draft = { type: 'FeatureCollection', features: coords.length < 2 ? [] : [{ type: 'Feature', properties: {}, geometry }] };
      current = number;
      showSelection();
    },
    corners(coords) {
      markers.splice(0).forEach(marker => marker.remove());
      coords.forEach((xy, i) => {
        const element = document.createElement('div');
        element.className = 'corner';
        element.textContent = i + 1;
        element.title = 'Góc ' + (i + 1);
        element.addEventListener('click', event => event.stopPropagation());
        const marker = new gl.Marker({ element, draggable: true, pitchAlignment: 'viewport' })
          .setLngLat(xy).addTo(map);
        marker.on('drag', () => onDrag(i, marker.getLngLat()));
        markers.push(marker);
      });
    },
  };
}
