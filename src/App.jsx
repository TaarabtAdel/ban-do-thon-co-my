import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";

const MAP_STYLE =
  "https://api.maptiler.com/maps/dataviz-light/style.json?key=gD24Fo4QKWZcr1lYM7WT";

const HOUSE_FILES = [
  "layer-1-20.geojson",
  "layer-21-40.geojson",
  "layer-41-60.geojson",
  "layer-61-80.geojson",
  "layer-81-111.geojson",
  "layer-112-200.geojson",
  "layer-201-230.geojson",
];

function polygonArea(feature) {
  const ring = feature?.geometry?.coordinates?.[0];
  if (!ring) return null;

  let area = 0;
  for (let index = 0; index < ring.length - 1; index++) {
    area += ring[index][0] * ring[index + 1][1] - ring[index + 1][0] * ring[index][1];
  }

  return Math.abs(area) * 111320 * 111320 * Math.cos((17.007 * Math.PI) / 180);
}

function polygonBounds(feature) {
  const ring = feature?.geometry?.coordinates?.[0];
  if (!ring) return null;

  return ring.reduce(
    (bounds, coordinate) => bounds.extend(coordinate),
    new maplibregl.LngLatBounds(ring[0], ring[0])
  );
}

export default function App() {
  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const popupRef = useRef(null);
  const selectedIdRef = useRef(null);
  const [houses, setHouses] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedHouse, setSelectedHouse] = useState(null);

  const searchResults = useMemo(() => {
    const value = search.trim().toLowerCase();
    if (!value) return [];

    return houses
      .filter((feature) =>
        String(feature.properties.Name).toLowerCase().includes(value)
      )
      .slice(0, 12);
  }, [houses, search]);

  useEffect(() => {
    let cancelled = false;

    async function loadHouses() {
      const collections = await Promise.all(
        HOUSE_FILES.map((file) =>
          fetch(`/data/${encodeURIComponent(file)}`).then((response) => {
            if (!response.ok) throw new Error(`Không thể tải ${file}`);
            return response.json();
          })
        )
      );

      if (cancelled) return;

      const features = collections.flatMap((collection) =>
        collection.features
          .filter((feature) => feature.geometry?.type === "Polygon")
          .map((feature) => ({
            ...feature,
            id: Number(feature.properties.Name),
          }))
      );
      setHouses(features);
    }

    loadHouses().catch((error) => console.error(error));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;

    maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: MAP_STYLE,
      center: [107.08575, 17.007],
      zoom: 14.5,
      pitch: 55,
      bearing: 0,
      maxPitch: 70,
      minZoom: 12,
      maxZoom: 20,
      attributionControl: { compact: true },
    });

    mapRef.current = map;
    popupRef.current = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 14,
      className: "house-popup",
    });

    map.addControl(
      new maplibregl.NavigationControl({ visualizePitch: true }),
      "bottom-right"
    );

    map.on("mouseenter", "houses-fill", () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", "houses-fill", () => {
      map.getCanvas().style.cursor = "";
    });

    map.on("click", "houses-fill", (event) => {
      const feature = event.features?.[0];
      if (feature) selectHouse(feature);
    });

    map.on("moveend", () => {
      const center = map.getCenter();
      history.replaceState(
        null,
        "",
        `#${map.getZoom().toFixed(2)}/${center.lat.toFixed(6)}/${center.lng.toFixed(6)}/${map.getBearing().toFixed(0)}/${map.getPitch().toFixed(0)}`
      );
    });

    const hash = location.hash.replace(/^#/, "").split("/");
    if (hash.length >= 5) {
      const [zoom, lat, lng, bearing, pitch] = hash.map(Number);
      if ([zoom, lat, lng, bearing, pitch].every(Number.isFinite)) {
        map.jumpTo({ zoom, center: [lng, lat], bearing, pitch });
      }
    }

    return () => {
      popupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !houses.length) return;

    if (!map.isStyleLoaded()) {
      map.once("load", () => addHouseLayers(map, houses));
      return;
    }
    addHouseLayers(map, houses);
  }, [houses]);

  function addHouseLayers(map, features) {
    const collection = { type: "FeatureCollection", features };
    const source = map.getSource("houses");

    if (source) {
      source.setData(collection);
      return;
    }

    map.addSource("houses", {
      type: "geojson",
      data: collection,
      promoteId: "Name",
    });

    map.addLayer({
      id: "houses-fill",
      type: "fill-extrusion",
      source: "houses",
      minzoom: 13,
      paint: {
        "fill-extrusion-height": [
          "case",
          ["boolean", ["feature-state", "selected"], false],
          7,
          3.8,
        ],
        "fill-extrusion-base": 0,
        "fill-extrusion-color": [
          "case",
          ["boolean", ["feature-state", "selected"], false],
          "#7fa7c5",
          "#b2b8a6",
        ],
        "fill-extrusion-opacity": 0.92,
      },
    });

    map.addLayer({
      id: "houses-outline",
      type: "line",
      source: "houses",
      paint: {
        "line-color": "#5f7467",
        "line-width": 1,
        "line-opacity": 0.8,
      },
    });

    const firstRing = features[0].geometry.coordinates[0];
    const bounds = features.reduce((result, feature) => {
      feature.geometry.coordinates[0].forEach((coordinate) =>
        result.extend(coordinate)
      );
      return result;
    }, new maplibregl.LngLatBounds(firstRing[0], firstRing[0]));

    map.fitBounds(bounds, {
      padding: 80,
      maxZoom: 16.2,
      pitch: 55,
      duration: 800,
    });
  }

  function selectHouse(feature) {
    const map = mapRef.current;
    if (!map || !feature) return;

    const houseId = Number(feature.properties.Name);

    if (selectedIdRef.current !== null && selectedIdRef.current !== houseId) {
      map.setFeatureState(
        { source: "houses", id: selectedIdRef.current },
        { selected: false }
      );
    }

    selectedIdRef.current = houseId;
    map.setFeatureState(
      { source: "houses", id: houseId },
      { selected: true }
    );

    const bounds = polygonBounds(feature);
    if (bounds) {
      map.fitBounds(bounds, {
        padding: 140,
        maxZoom: 18,
        pitch: 55,
        duration: 700,
      });
    }

    const area = polygonArea(feature);
    setSelectedHouse({
      id: houseId,
      name: `Nhà số ${feature.properties.Name}`,
      area: area ? `${Math.round(area).toLocaleString("vi-VN")} m²` : null,
    });

    const ring = feature.geometry.coordinates[0];
    const lng = ring.reduce((sum, coordinate) => sum + coordinate[0], 0) / ring.length;
    const lat = ring.reduce((sum, coordinate) => sum + coordinate[1], 0) / ring.length;
    popupRef.current
      ?.setLngLat([lng, lat])
      .setHTML(`<strong>Nhà số ${feature.properties.Name}</strong>`)
      .addTo(map);
  }

  function focusSearchResult(feature) {
    setSearch(`Nhà số ${feature.properties.Name}`);
    selectHouse(feature);
  }

  function resetMap() {
    if (!mapRef.current || !houses.length) return;

    const firstRing = houses[0].geometry.coordinates[0];
    const bounds = houses.reduce((result, feature) => {
      feature.geometry.coordinates[0].forEach((coordinate) =>
        result.extend(coordinate)
      );
      return result;
    }, new maplibregl.LngLatBounds(firstRing[0], firstRing[0]));

    mapRef.current.fitBounds(bounds, {
      padding: 80,
      maxZoom: 16.2,
      pitch: 55,
      duration: 800,
    });
  }

  function clearSelection() {
    const map = mapRef.current;
    if (map && selectedIdRef.current !== null) {
      map.setFeatureState(
        { source: "houses", id: selectedIdRef.current },
        { selected: false }
      );
    }
    selectedIdRef.current = null;
    setSelectedHouse(null);
    popupRef.current?.remove();
  }

  return (
    <main className="map-shell">
      <div ref={mapContainer} className="map-canvas" />

      <header className="map-title">
        <span className="status-dot" />
        <span>Thôn Cổ Mỹ</span>
      </header>

      <div className="search-wrap">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4 4" />
        </svg>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          type="search"
          placeholder="Tìm số nhà hoặc địa điểm"
          aria-label="Tìm kiếm địa điểm"
        />
        {search && (
          <button
            className="clear-search"
            type="button"
            aria-label="Xóa tìm kiếm"
            onClick={() => setSearch("")}
          >
            ×
          </button>
        )}
        {searchResults.length > 0 && (
          <ul className="search-results">
            {searchResults.map((feature) => (
              <li key={feature.id}>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => focusSearchResult(feature)}
                >
                  <strong>Nhà số {feature.properties.Name}</strong>
                  <span>Thôn Cổ Mỹ</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {selectedHouse && (
        <aside className="house-panel" role="dialog" aria-label={selectedHouse.name}>
          <button type="button" aria-label="Đóng" onClick={clearSelection}>×</button>
          <p>Thông tin thửa nhà</p>
          <h2>{selectedHouse.name}</h2>
          <div className="house-meta">
            <span>Mã: <strong>{selectedHouse.id}</strong></span>
            <span>{selectedHouse.area || "Diện tích chưa xác định"}</span>
          </div>
        </aside>
      )}

      <button
        className="locate-button"
        type="button"
        aria-label="Về trung tâm bản đồ"
        title="Về trung tâm"
        onClick={resetMap}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <circle cx="12" cy="12" r="8" />
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
        </svg>
      </button>
    </main>
  );
}
