import { addVillage, setVillage } from "./village.js";
import HouseQr, { mapHash } from "./HouseQr.jsx";
import { labelLayout, withHouseLabel } from "./houseLabels.js";
import { requestPosition } from "./location.js";
import { fetchRoute, navigate } from "./navigation.js";
import { normalize, unlocated } from "./households.js";
import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";

const MAP_STYLE =
  "https://api.maptiler.com/maps/dataviz-light/style.json?key=gD24Fo4QKWZcr1lYM7WT";

const HOUSE_FILES = [
  "Layer 1-20.geojson",
  "Layer 21-40.geojson",
  "Layer 41-60.geojson",
  "Layer 61-80.geojson",
  "Layer 81-111.geojson",
  "Layer 112-200.geojson",
  "Layer 201-230.geojson",
  "Layer 300-400.geojson",
  "Layer 400-500.geojson",
];

function createRouteArrowImage() {
  const canvas = document.createElement("canvas");
  canvas.width = 40;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  // MapLibre rotates this right-facing arrow along the route.
  ctx.beginPath();
  ctx.moveTo(2, 2);
  ctx.lineTo(18, 8);
  ctx.lineTo(2, 14);
  ctx.lineTo(5, 8);
  ctx.closePath();
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.lineJoin = "round";
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#125bb5";
  ctx.stroke();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function createHouseMarkerImage() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.beginPath();
  context.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#2f7a45";
  context.beginPath();
  context.arc(size / 2, size / 2, size / 2 - 7, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#ffffff";
  context.beginPath();
  context.moveTo(16, 31);
  context.lineTo(32, 17);
  context.lineTo(48, 31);
  context.lineTo(44, 31);
  context.lineTo(44, 47);
  context.lineTo(20, 47);
  context.lineTo(20, 31);
  context.closePath();
  context.fill();

  context.fillStyle = "#2f7a45";
  context.fillRect(29, 38, 6, 9);

  return context.getImageData(0, 0, size, size);
}

function createGateMarkerImage() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#b63b20";
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(32, 32, 29, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.fill(new Path2D("M10 25 L32 13 L54 25 L51 28 H13 Z M17 30 H47 V49 H41 V35 H23 V49 H17 Z"));
  return ctx.getImageData(0, 0, 64, 64);
}

function createSelectedHouseMarkerImage() {
  const width = 96;
  const height = 112;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");
  context.fillStyle = "#ed1c24";
  context.beginPath();
  context.moveTo(48, 108);
  context.bezierCurveTo(42, 96, 13, 69, 13, 43);
  context.bezierCurveTo(13, 21, 29, 8, 48, 8);
  context.bezierCurveTo(67, 8, 83, 21, 83, 43);
  context.bezierCurveTo(83, 69, 54, 96, 48, 108);
  context.closePath();
  context.fill();

  context.fillStyle = "#ffffff";
  context.beginPath();
  context.arc(48, 43, 18, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#2f7a45";
  context.beginPath();
  context.moveTo(36, 43);
  context.lineTo(48, 33);
  context.lineTo(60, 43);
  context.lineTo(57, 43);
  context.lineTo(57, 54);
  context.lineTo(39, 54);
  context.lineTo(39, 43);
  context.closePath();
  context.fill();
  context.fillRect(45, 47, 6, 7);

  return context.getImageData(0, 0, width, height);
}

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

function pointInPolygon(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses = (yi > lat) !== (yj > lat) &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

const directions = {
  left: ["←", "Rẽ trái"],
  right: ["→", "Rẽ phải"],
  "slight left": ["↖", "Chếch trái"],
  "slight right": ["↗", "Chếch phải"],
  "sharp left": ["↙", "Rẽ ngoặt trái"],
  "sharp right": ["↘", "Rẽ ngoặt phải"],
  straight: ["↑", "Đi thẳng"],
  uturn: ["↶", "Quay đầu"],
};

function formatRouteStep({ maneuver = {}, name, distance }) {
  const { type, modifier, exit } = maneuver;
  const [arrow, action] = directions[modifier] ?? ["•", "Đi tiếp"];
  const road = name ? ` vào ${name}` : "";
  if (type === "depart") {
    return { arrow: "↑", instruction: name ? `Xuất phát trên ${name}` : "Xuất phát", distance };
  }
  if (type === "arrive") {
    const side = modifier === "left" ? " bên trái" : modifier === "right" ? " bên phải" : "";
    return { arrow: "⚑", instruction: `Đã đến điểm đích${side}` };
  }
  if (["roundabout", "rotary", "roundabout turn"].includes(type)) {
    const instruction = exit ? `Tại vòng xuyến, đi theo lối ra thứ ${exit}` : "Đi vào vòng xuyến";
    return { arrow: "↺", instruction: instruction + road, distance };
  }
  const side = modifier?.endsWith("left") ? " bên trái" : modifier?.endsWith("right") ? " bên phải" : "";
  const special = {
    fork: `Đi theo nhánh${side}`,
    merge: `Nhập làn${side}`,
    "off ramp": `Đi theo lối ra${side}`,
    "on ramp": `Đi theo đường dẫn${side}`,
  };
  const verb = special[type] ?? action;
  const suffix = name && (verb === "Đi thẳng" || verb === "Đi tiếp") ? ` trên ${name}` : road;
  return { arrow, instruction: verb + suffix, distance };
}

export default function App() {
  const [live, setLive] = useState(null);
  const session = useRef(null);
  const preview = useRef(null);
  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const popupRef = useRef(null);
  const selectedIdRef = useRef(null);
  const initialHashRef = useRef(location.hash);
  const [village, showVillage] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const locationRequest = useRef(null);
  const routeOriginRef = useRef(null);
  const routeDestinationRef = useRef(null);
  const routeModeRef = useRef(null);
  const [places, setPlaces] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedHouse, setSelectedHouse] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);
  const [isRouting, setIsRouting] = useState(false);
  const [routeMode, setRouteMode] = useState(null);
  const [routeOrigin, setRouteOrigin] = useState(null);
  const [routeDestination, setRouteDestination] = useState(null);

  const searchResults = useMemo(() => {
    const value = normalize(search);
    if (!value) return [];

    const houseNumber = value.match(/^(?:nha so |so |nha )?(\d+(?:\.\d*)?)$/)?.[1];
    if (houseNumber) {
      const exact = places.filter(({ properties }) => properties.number === houseNumber);
      if (exact.length) return exact;
      return places.filter(({ properties }) => properties.number?.startsWith(houseNumber));
    }

    const matches = places.filter(({ properties: { label, detail } }) =>
      normalize(label).includes(value) || (detail && normalize(detail).includes(value))
    );
    return matches.concat(unlocated.filter(label => normalize(label).includes(value)));
  }, [places, search]);

  useEffect(() => {
    let cancelled = false;

    async function loadPlaces() {
      async function loadFile(file) {
        const response = await fetch(`./data/${encodeURIComponent(file)}?v=${__BUILD_VERSION__}`);
        if (!response.ok) throw new Error(`Không thể tải ${file}`);
        return response.json();
      }

      const [gates, ...collections] = await Promise.all([
        loadFile("Gates.geojson").catch(error => {
          console.error(error);
          return { features: [] };
        }),
        ...HOUSE_FILES.map(loadFile),
      ]);

      if (cancelled) return;

      const features = collections.flatMap((collection) =>
        collection.features
          .filter((feature) => feature.geometry?.type === "Polygon")
      ).map(withHouseLabel);
      const points = gates.features
        .filter(feature => feature.geometry?.type === "Point")
        .map((feature, index) => ({
          ...feature,
          id: features.length + index + 1,
          properties: { ...feature.properties, label: String(feature.properties.Name || "Chưa xác định"), infoTitle: "Thông tin cổng chào" },
        }));
      setPlaces([...features, ...points]);
    }

    loadPlaces().catch((error) => console.error(error));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;

    maplibregl.setWorkerUrl("./maplibre-gl-worker.mjs");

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
    window.__banDoMap = map;
    popupRef.current = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 14,
      className: "house-popup",
    });

    map.on("mouseenter", "houses-fill", () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", "houses-fill", () => {
      map.getCanvas().style.cursor = "";
    });

    map.on("moveend", () => {
      if (session.current) return;
      history.replaceState(null, "", mapHash(map));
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
      session.current?.stop();
      preview.current?.abort();
      locationRequest.current = null;
      map.remove();
      if (window.__banDoMap === map) delete window.__banDoMap;
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !places.length) return;

    if (!map.isStyleLoaded()) {
      map.once("load", () => addPlaceLayers(map, places));
      return;
    }
    addPlaceLayers(map, places);
  }, [places]);

  function addPlaceLayers(map, places) {
    const features = places.filter(place => place.geometry.type === "Polygon");
    const points = places.filter(place => place.geometry.type === "Point");
    const placesById = new Map(places.map(place => [place.id, place]));
    const collection = { type: "FeatureCollection", features };
    // Neo icon vào tâm thửa gốc trước khi MapLibre chia polygon theo ô bản đồ.
    const markers = {
      type: "FeatureCollection",
      features: features.map(feature => ({
        ...feature,
        geometry: {
          type: "Point",
          coordinates: polygonBounds(feature).getCenter().toArray(),
        },
      })),
    };
    const source = map.getSource("houses");

    if (source) {
      source.setData(collection);
      map.getSource("house-centers").setData(markers);
      return;
    }

    map.addSource("house-centers", { type: "geojson", data: markers });
    map.addSource("houses", {
      type: "geojson",
      data: collection,
    });

    map.addLayer({
      id: "houses-fill",
      type: "fill-extrusion",
      source: "houses",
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
          "#ef9a32",
          "#ef7d16",
        ],
        "fill-extrusion-vertical-gradient": true,
        "fill-extrusion-opacity": 0.96,
      },
    });

    map.addLayer({
      id: "houses-outline",
      type: "line",
      source: "houses",
      paint: {
        "line-color": "#76513f",
        "line-width": 1,
        "line-opacity": 0.8,
      },
    });

    if (!map.hasImage("house-marker")) {
      map.addImage("house-marker", createHouseMarkerImage());
    }
    if (!map.hasImage("selected-house-marker")) {
      map.addImage("selected-house-marker", createSelectedHouseMarkerImage());
    }

    // Dùng phông chữ có sẵn trong bản đồ nền.
    const font = map.getStyle().layers
      .map(layer => layer.layout?.["text-font"])
      .find(stack => Array.isArray(stack) && stack.length && stack.every(item => typeof item === "string"));

    map.addLayer({
      id: "houses-markers",
      type: "symbol",
      source: "house-centers",
      layout: {
        "icon-image": "house-marker",
        "icon-size": [
          "interpolate",
          ["linear"],
          ["zoom"],
          14,
          0.20,
          16,
          0.28,
          18,
          0.36,
        ],
        "icon-anchor": "center",
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    });

    map.addLayer({
      id: "house-labels",
      type: "symbol",
      source: "house-centers",
      paint: {
        "text-color": "#2149aa",
        "text-halo-color": "#ffffff",
        "text-halo-width": 2,
      },
      layout: {
        ...labelLayout,
        ...(font && { "text-font": font }),
      },
    });

    // Đặt cổng bên trên lớp tên hộ để nhãn cổng được ưu tiên khi thiếu chỗ.
    map.addSource("gates", {
      type: "geojson",
      data: { type: "FeatureCollection", features: points },
    });
    map.addImage("gate-marker", createGateMarkerImage(), { pixelRatio: 2 });
    map.addLayer({
      id: "gate-markers",
      type: "symbol",
      source: "gates",
      filter: ["==", ["geometry-type"], "Point"],
      layout: {
        "icon-image": "gate-marker",
        "icon-allow-overlap": true,
        "text-field": ["get", "Name"],
        ...(font && { "text-font": font }),
        "text-size": 14,
        "text-max-width": 10,
        "text-anchor": "bottom",
        "text-offset": [0, -1.4],
        "text-allow-overlap": true,
      },
      paint: {
        "text-color": "#932c18",
        "text-halo-color": "#fff",
        "text-halo-width": 2,
      },
    });

    const interactiveLayers = ["gate-markers", "house-labels", "houses-markers"];
    map.on("mouseenter", interactiveLayers, () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", interactiveLayers, () => {
      map.getCanvas().style.cursor = "";
    });
    map.on("click", (event) => {
      const feature = map.queryRenderedFeatures(event.point, {
        layers: [...interactiveLayers, ...(map.getLayer("models") ? ["models", "gardens"] : []), "houses-fill"],
      })[0];
      if (!feature) return;
      selectPlace(placesById.get(feature.id));
    });

    map.addSource("selected-house-point", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });

    map.addSource("route", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });

    map.addLayer({
      id: "route-casing",
      type: "line",
      source: "route",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": "#ffffff", "line-width": 10, "line-opacity": 0.9 },
    });

    map.addLayer({
      id: "route-line",
      type: "line",
      source: "route",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": "#1976d2", "line-width": 6, "line-opacity": 0.96 },
    });

    map.addImage("route-arrow", createRouteArrowImage(), { pixelRatio: 2 });
    map.addLayer({
      id: "route-arrows",
      type: "symbol",
      source: "route",
      layout: {
        "symbol-placement": "line",
        "symbol-spacing": 90,
        "icon-image": "route-arrow",
        "icon-rotation-alignment": "map",
        "icon-pitch-alignment": "map",
        "icon-keep-upright": false,
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    });

    map.addSource("route-origin", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });

    map.addLayer({
      id: "route-origin-point",
      type: "symbol",
      source: "route-origin",
      layout: {
        "icon-image": "selected-house-marker",
        "icon-size": 0.46,
        "icon-anchor": "bottom",
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    });

    map.addLayer({
      id: "selected-house-marker-layer",
      type: "symbol",
      source: "selected-house-point",
      layout: {
        "icon-image": "selected-house-marker",
        "icon-size": [
          "interpolate",
          ["linear"],
          ["zoom"],
          14,
          0.34,
          16,
          0.46,
          18,
          0.58,
        ],
        "icon-anchor": "bottom",
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    });

    addVillage(map, features);
    setVillage(map, true);
    setMapReady(true);
    fitPlaces(map, places);

    const [zoom, lat, lng, bearing, pitch] = initialHashRef.current
      .replace(/^#/, "")
      .split("/")
      .map(Number);
    if ([zoom, lat, lng, bearing, pitch].every(Number.isFinite)) {
      const placeAtUrl = points.find(({ geometry }) => {
        const [x, y] = geometry.coordinates;
        return x.toFixed(6) === lng.toFixed(6) && y.toFixed(6) === lat.toFixed(6);
      }) ?? features.find((feature) =>
        pointInPolygon(lng, lat, feature.geometry.coordinates[0])
      );
      if (placeAtUrl) map.once("idle", () => !routeModeRef.current && !locationRequest.current && selectPlace(placeAtUrl));
    }
  }

  function selectPlace(feature) {
    cancelLocation();
    if (session.current || !feature) return;
    if (routeModeRef.current === "route-active") clearSelection();
    const map = mapRef.current;
    if (!map) return;

    const isPoint = feature.geometry.type === "Point";
    const placeId = feature.id;

    if (selectedIdRef.current !== null && selectedIdRef.current !== placeId) {
      map.setFeatureState(
        { source: "houses", id: selectedIdRef.current },
        { selected: false }
      );
    }

    selectedIdRef.current = isPoint ? null : placeId;
    if (!isPoint) {
      map.setFeatureState({ source: "houses", id: placeId }, { selected: true });
    }

    if (!routeOriginRef.current) {
      const currentCenter = map.getCenter();
      routeOriginRef.current = { lng: currentCenter.lng, lat: currentCenter.lat };
    }

    const bounds = isPoint ? null : polygonBounds(feature);
    const center = isPoint
      ? { lng: feature.geometry.coordinates[0], lat: feature.geometry.coordinates[1] }
      : bounds?.getCenter();
    if (isPoint) {
      map.easeTo({ center, zoom: Math.max(17, map.getZoom()) });
    } else if (bounds) {
      map.fitBounds(bounds, {
        padding: 140,
        maxZoom: 18,
        pitch: 55,
        duration: 700,
      });
    }

    const area = isPoint ? null : polygonArea(feature);
    const lng = Number.isFinite(center?.lng) ? center.lng : null;
    const lat = Number.isFinite(center?.lat) ? center.lat : null;

    const house = {
      id: placeId,
      infoTitle: feature.properties.infoTitle ?? "Thông tin thửa nhà",
      name: feature.properties.label,
      number: isPoint ? null : feature.properties.number || "Chưa xác định",
      detail: feature.properties.detail,
      area: area ? `${Math.round(area).toLocaleString("vi-VN")} m²` : null,
      lng,
      lat,
      coordinates: lng !== null && lat !== null
        ? `${lat.toFixed(6)}, ${lng.toFixed(6)}`
        : "Chưa xác định",
    };

    if (routeModeRef.current === "select-destination") {
      const origin = routeOriginRef.current;
      map.getSource("selected-house-point")?.setData({
        type: "FeatureCollection",
        features: [{ type: "Feature", geometry: { type: "Point", coordinates: [lng, lat] }, properties: { id: placeId } }],
      });
      setRouteDestination(house);
      setSelectedHouse(house);
      routeDestinationRef.current = house;
      routeModeRef.current = "route-active";
      setRouteMode("route-active");
      setSearch("");
      calculateRouteBetween(origin, house);
      return;
    }

    if (routeModeRef.current === "select-origin") {
      const destination = routeDestinationRef.current;
      map.getSource("route-origin")?.setData({
        type: "FeatureCollection",
        features: [{ type: "Feature", geometry: { type: "Point", coordinates: [lng, lat] }, properties: { id: placeId } }],
      });
      setRouteOrigin(house);
      setSelectedHouse(house);
      setRouteMode("route-active");
      setSearch("");
      routeOriginRef.current = { lng: house.lng, lat: house.lat };
      routeDestinationRef.current = destination;
      routeModeRef.current = "route-active";
      calculateRouteBetween(house, destination);
      return;
    }

    map.getSource("selected-house-point")?.setData({
      type: "FeatureCollection",
      features: [{ type: "Feature", geometry: { type: "Point", coordinates: [lng, lat] }, properties: { id: placeId } }],
    });
    setSelectedHouse(house);
  }

  function focusSearchResult(feature) {
    setSearch("");
    selectPlace(feature);
  }

  function resetMap() {
    clearSelection();
    if (mapRef.current && places.length) fitPlaces(mapRef.current, places);
  }

  function fitPlaces(map, places) {
    const bounds = new maplibregl.LngLatBounds();
    for (const { geometry } of places) {
      if (geometry.type === "Point") bounds.extend(geometry.coordinates.slice(0, 2));
      else geometry.coordinates[0].forEach(coord => bounds.extend(coord));
    }
    map.fitBounds(bounds, {
      padding: 80,
      maxZoom: 16.2,
      pitch: 55,
      duration: 800,
    });
  }

  function startNavigation(destination) {
    cancelLocation();
    const map = mapRef.current;
    clearRoute();
    setSearch("");
    map.getSource("selected-house-point")?.setData({
      type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [destination.lng, destination.lat] },
    });
    const dot = document.createElement("div");
    dot.className = "gps-dot";
    const marker = new maplibregl.Marker({ element: dot });
    let first = true;
    const navigation = navigate(destination, formatRouteStep,
      state => setLive({ ...state, target: destination.name }),
      (center, heading, speed) => {
        marker.setLngLat(center);
        if (first) marker.addTo(map);
        const bearing = Number.isFinite(heading) && speed > 1 ? heading : first ? 0 : map.getBearing();
        map.easeTo({ center, bearing, zoom: first ? 17 : map.getZoom(), pitch: 40, duration: 600 });
        first = false;
      },
      geometry => map.getSource("route")?.setData({ type: "Feature", properties: {}, geometry })
    );
    session.current = {
      toggle: navigation.toggle,
      stop() {
        navigation.stop();
        marker.remove();
      },
    };
  }

  function stopNavigation() {
    session.current?.stop();
    session.current = null;
    setLive(null);
    clearSelection();
    mapRef.current?.easeTo({ bearing: 0, pitch: 0 });
  }

  async function calculateRouteBetween(origin, destination) {
    if (!mapRef.current || origin?.lat == null || origin?.lng == null || destination?.lat == null || destination?.lng == null) return;

    preview.current?.abort();
    const request = new AbortController();
    preview.current = request;
    setIsRouting(true);
    setRouteInfo(null);
    try {
      const route = await fetchRoute(origin, destination, request.signal);
      if (request.signal.aborted) return;

      mapRef.current.getSource("route")?.setData({
        type: "FeatureCollection",
        features: [{
          type: "Feature",
          properties: {},
          geometry: route.geometry,
        }],
      });

      const steps = route.legs?.[0]?.steps || [];
      setRouteInfo({
        distance: route.distance,
        duration: route.duration,
        steps: steps.map(formatRouteStep),
      });

      const coordinates = route.geometry.coordinates;
      if (coordinates.length) {
        const bounds = coordinates.reduce(
          (result, coordinate) => result.extend(coordinate),
          new maplibregl.LngLatBounds(coordinates[0], coordinates[0])
        );
        mapRef.current.fitBounds(bounds, { padding: 180, maxZoom: 17, pitch: 55, duration: 900 });
      }
    } catch (error) {
      if (!request.signal.aborted) setRouteInfo({ error: error.message });
    } finally {
      if (!request.signal.aborted) setIsRouting(false);
    }
  }

  function cancelLocation() {
    locationRequest.current = null;
    setLocating(false);
  }

  function locateUser() {
    if (!window.isSecureContext || !navigator.geolocation) {
      window.alert("Không thể định vị. Hãy mở bản đồ bằng HTTPS trên trình duyệt hỗ trợ GPS.");
      return;
    }

    const request = Symbol();
    locationRequest.current = request;
    setLocating(true);
    requestPosition(
      navigator.geolocation,
      ({ coords: { longitude: lng, latitude: lat, accuracy } }) => {
        const origin = {
          id: "gps",
          accuracy: Math.ceil(accuracy),
          name: "Vị trí hiện tại",
          lng, lat,
          coordinates: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
        };
        clearSelection();
        setSearch("");
        setSelectedHouse(origin);
        startFromPoint(origin);
        const map = mapRef.current;
        const { clientWidth, clientHeight } = map.getContainer();
        map.easeTo({
          center: [lng, lat],
          zoom: 17,
          offset: clientWidth <= 600 ? [0, -clientHeight * 0.2] : [215, 0],
        });
      },
      message => {
        cancelLocation();
        window.alert(message);
      },
      () => locationRequest.current === request
    );
  }

  function startFromPoint(house) {
    cancelLocation();
    clearRoute();
    routeModeRef.current = "select-destination";
    routeOriginRef.current = { lng: house.lng, lat: house.lat };
    routeDestinationRef.current = null;
    mapRef.current?.getSource("route-origin")?.setData({
      type: "FeatureCollection",
      features: [{ type: "Feature", geometry: { type: "Point", coordinates: [house.lng, house.lat] }, properties: { id: house.id } }],
    });
    mapRef.current?.getSource("selected-house-point")?.setData({
      type: "FeatureCollection",
      features: [],
    });
    setRouteOrigin(house);
    setRouteDestination(null);
    setRouteMode("select-destination");
  }

  function startToHouse(house) {
    cancelLocation();
    clearRoute();
    routeModeRef.current = "select-origin";
    routeOriginRef.current = null;
    routeDestinationRef.current = house;
    mapRef.current?.getSource("route-origin")?.setData({
      type: "FeatureCollection",
      features: [],
    });
    mapRef.current?.getSource("selected-house-point")?.setData({
      type: "FeatureCollection",
      features: [{ type: "Feature", geometry: { type: "Point", coordinates: [house.lng, house.lat] }, properties: { id: house.id } }],
    });
    setRouteDestination(house);
    setRouteOrigin(null);
    setRouteMode("select-origin");
  }

  function clearRoute() {
    preview.current?.abort();
    setIsRouting(false);
    const map = mapRef.current;
    map?.getSource("route")?.setData({ type: "FeatureCollection", features: [] });
    map?.getSource("route-origin")?.setData({ type: "FeatureCollection", features: [] });
    setRouteInfo(null);
  }

  function clearSelection() {
    cancelLocation();
    const map = mapRef.current;
    if (map && selectedIdRef.current !== null) {
      map.setFeatureState(
        { source: "houses", id: selectedIdRef.current },
        { selected: false }
      );
    }
    selectedIdRef.current = null;
    routeOriginRef.current = null;
    routeDestinationRef.current = null;
    routeModeRef.current = null;
    setRouteMode(null);
    setRouteOrigin(null);
    setRouteDestination(null);
    clearRoute();
    routeOriginRef.current = null;
    map?.getSource("selected-house-point")?.setData({
      type: "FeatureCollection",
      features: [],
    });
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
          onKeyDown={(event) => {
            if (event.key === "Enter" && searchResults.length > 0 && typeof searchResults[0] !== "string") {
              event.preventDefault();
              focusSearchResult(searchResults[0]);
            }
          }}
          placeholder="Tìm tên hộ, số nhà hoặc địa điểm"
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
            {searchResults.map((feature, index) => typeof feature === "string" ? (
              <li key={feature}>
                <button type="button" disabled>
                  <strong>{feature}</strong>
                  <span>Chưa xác định vị trí</span>
                </button>
              </li>
            ) : (
              <li key={`${feature.id}-${index}`}>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => focusSearchResult(feature)}
                >
                  <strong>{feature.properties.label}</strong>
                  <span>
                    {feature.properties.number && `Số nhà ${feature.properties.number} · `}
                    {feature.properties.detail || "Thôn Cổ Mỹ"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {live && (
        <aside className="gps-panel">
          <small>{live.target} {live.distance != null && " · Còn " + live.distance + " m · " + live.minutes + " phút"}</small>
          <strong>{live.message}</strong>
          {live.warning && <small>{live.warning}</small>}
          <div>
            {!live.done && <button disabled={!live.voice} onClick={() => session.current?.toggle()}>
              {!live.voice ? "Máy không hỗ trợ đọc" : live.muted ? "Bật giọng nói" : "Tắt giọng nói"}
            </button>}
            <button onClick={stopNavigation}>{live.done ? "Đóng" : "Dừng dẫn đường"}</button>
          </div>
        </aside>
      )}
      {selectedHouse && !live && (
        <aside className="house-panel" role="dialog" aria-label={selectedHouse.name}>
          <button className="house-panel-close" type="button" aria-label="Đóng" onClick={clearSelection}>×</button>
          <div className="house-panel-header">
            <span className="house-panel-kicker">Thôn Cổ Mỹ</span>
            <h2>{selectedHouse.name.split(" · ")[0]}</h2>
            {selectedHouse.detail && <p>{selectedHouse.detail}</p>}
            {selectedHouse.id !== "gps" && <p>Vị trí: thôn Cổ Mỹ, xã Cửa Tùng, tỉnh Quảng Trị</p>}
            {selectedHouse.id === "gps" && (
              <p>Tọa độ: {selectedHouse.coordinates}<br />Độ chính xác: khoảng {selectedHouse.accuracy} m</p>
            )}
          </div>
          {routeMode && (
            <div className="route-point-fields">
              <div>
                <span>○</span>
                <strong>{routeOrigin?.name || "Nhập điểm xuất phát..."}</strong>
              </div>
              <button type="button" aria-label="Đổi chiều" onClick={() => {
                if (routeOrigin && routeDestination) {
                  const oldOrigin = routeOrigin;
                  const oldDestination = routeDestination;
                  setRouteOrigin(oldDestination);
                  setRouteDestination(oldOrigin);
                  routeDestinationRef.current = oldOrigin;
                  routeOriginRef.current = { lng: oldDestination.lng, lat: oldDestination.lat };
                  calculateRouteBetween(oldDestination, oldOrigin);
                }
              }}>↕</button>
              <div>
                <span>⌖</span>
                <strong>{routeDestination?.name || "Nhập điểm đến..."}</strong>
              </div>
              {routeMode === "select-destination" && <p>Chọn điểm đến trên bản đồ</p>}
              {routeMode === "select-origin" && <p>Chọn điểm bắt đầu trên bản đồ</p>}
              {routeMode === "route-active" && <p>Tuyến đường đang hiển thị trên bản đồ</p>}
            </div>
          )}
          {selectedHouse.id !== "gps" && <div className="house-directions">
            <button
              type="button"
              onClick={() => startFromPoint(selectedHouse)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m12 3 8 18-8-4-8 4 8-18Z" />
              </svg>
              Từ đây
            </button>
            <button
              type="button"
              onClick={() => startToHouse(selectedHouse)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 22s7-6.1 7-12A7 7 0 1 0 5 10c0 5.9 7 12 7 12Z" />
                <circle cx="12" cy="10" r="2.4" />
              </svg>
              Đến đây
            </button>
          </div>}
          {routeInfo && (
            <div className="route-panel">
              {routeInfo.error ? (
                <p className="route-error">{routeInfo.error}</p>
              ) : (
                <>
                  <div className="route-summary">
                    <strong>{(routeInfo.distance / 1000).toFixed(1)} km</strong>
                    <span>{Math.max(1, Math.round(routeInfo.duration / 60))} phút</span>
                  </div>
                  <p className="route-status">{isRouting ? "Đang tính đường..." : "Xem trước tuyến đường"}</p>
                  <div className="route-steps">
                    {routeInfo.steps.map((step, index) => (
                      <div className="route-step" key={`${step.instruction}-${index}`}>
                        <span className="route-step-arrow">{step.arrow}</span>
                        <div>
                          <strong>{step.instruction}</strong>
                          {step.distance > 0 && <span>{step.distance >= 1000 ? `${(step.distance / 1000).toFixed(1)} km` : `${Math.round(step.distance)} m`}</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          {isRouting && !routeInfo && <div className="route-loading">Đang tính tuyến đường...</div>}
          {routeMode !== "select-destination" && (
            <div className="gps-start">
              <button onClick={() => startNavigation(routeDestination || selectedHouse)}>Bắt đầu dẫn đường</button>
              <small>Từ GPS đến {(routeDestination || selectedHouse).name}. Tọa độ được gửi đến OSRM để tính tuyến.</small>
            </div>
          )}
          {selectedHouse.id !== "gps" && <div className="house-panel-body">
            <p>{selectedHouse.infoTitle}</p>
            <div className="house-meta">
              {selectedHouse.number && <span>Số nhà: <strong>{selectedHouse.number}</strong></span>}
              {selectedHouse.area && <span>{selectedHouse.area}</span>}
              <span className="house-coordinates">Tọa độ: {selectedHouse.coordinates}</span>
            </div>
            <HouseQr key={selectedHouse.id} house={selectedHouse} mapRef={mapRef} />
          </div>}
        </aside>
      )}

      <div className="map-controls" role="group" aria-label="Điều khiển bản đồ">
        <button type="button" className="locate-button village-toggle"
          disabled={!mapReady} aria-pressed={village}
          title="Bật hoặc tắt nhà và cây mô phỏng"
          onClick={() => {
            const map = mapRef.current;
            setVillage(map, !village);
            showVillage(!village);
            if (!village) {
              const camera = { pitch: 58, duration: 900 };
              if (map.getZoom() < 16) {
                // Start the overview demo where many adjoining lots are visible.
                camera.center = [107.095371, 17.017802];
                camera.zoom = 18.7;
              }
              map.easeTo(camera);
            }
          }}>
          3D Mô Phỏng
        </button>
        <button
          className="locate-button current-location"
          type="button"
          disabled={!mapReady || locating}
          aria-busy={locating}
          aria-label="Vị trí hiện tại"
          title="Lấy vị trí hiện tại"
          onClick={locateUser}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="3" fill="currentColor" />
            <circle cx="12" cy="12" r="8" />
            <path d="M12 1v4M12 19v4M1 12h4M19 12h4" />
          </svg>
          {locating ? "Đang tìm…" : "Vị trí"}
        </button>
        <button
          className="locate-button"
          type="button"
          aria-label="Về trung tâm bản đồ"
          title="Về trung tâm"
          onClick={resetMap}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 11 12 3l9 8v10h-6v-7H9v7H3Z" />
          </svg>
          Trung tâm
        </button>
        <button type="button" title="Thu nhỏ" aria-label="Thu nhỏ" onClick={() => mapRef.current?.zoomOut()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
        </button>
        <button type="button" title="Phóng to" aria-label="Phóng to" onClick={() => mapRef.current?.zoomIn()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg>
        </button>
      </div>
    </main>
  );
}
