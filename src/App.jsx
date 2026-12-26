import { addCemetery } from "./cemetery.js";
import { addPitch } from "./pitch.js";
import { MAP_STYLE, polygonBounds, addPlaceLayersToMap } from "./placeLayers.js";
import { addVillage, setVillage } from "./village.js";
import HouseQr, { mapHash } from "./HouseQr.jsx";
import { withHouseLabel, parcelFeature } from "./houseLabels.js";
import { requestPosition } from "./location.js";
import { fetchRoute, navigate } from "./navigation.js";
import { normalize } from "./households.js";
import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";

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

function polygonArea(feature) {
  const ring = feature?.geometry?.coordinates?.[0];
  if (!ring) return null;

  let area = 0;
  for (let index = 0; index < ring.length - 1; index++) {
    area += ring[index][0] * ring[index + 1][1] - ring[index + 1][0] * ring[index][1];
  }

  return Math.abs(area) * 111320 * 111320 * Math.cos((17.007 * Math.PI) / 180);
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

function CompassPanel({ mapRef }) {
  const [open, setOpen] = useState(false);
  const [pitch, setPitch] = useState(0);
  const [heading, setHeading] = useState(0);

  useEffect(() => {
    const map = mapRef.current;
    if (!open || !map) return;
    const sync = () => {
      setPitch(Math.round(map.getPitch()));
      setHeading((Math.round(map.getBearing()) + 360) % 360);
    };
    sync();
    map.on("rotate", sync);
    map.on("pitch", sync);
    return () => {
      map.off("rotate", sync);
      map.off("pitch", sync);
    };
  }, [open, mapRef]);

  const direction = ["Bắc", "Đông Bắc", "Đông", "Đông Nam", "Nam", "Tây Nam", "Tây", "Tây Bắc"][Math.round(heading / 45) % 8];
  return (
    <section id="compass-panel" popover="auto" aria-label="Góc nhìn bản đồ"
      onToggle={event => setOpen(event.newState === "open")}>
      <header>
        <strong>Góc nhìn bản đồ</strong>
        <button type="button" popoverTarget="compass-panel" popoverTargetAction="hide" aria-label="Đóng">×</button>
      </header>
      <label>Độ nghiêng <span>{pitch}°</span>
        <input type="range" min="0" max={mapRef.current?.getMaxPitch() ?? 70} value={pitch}
          aria-label="Độ nghiêng" onChange={event => mapRef.current.setPitch(event.target.valueAsNumber)} />
      </label>
      <label>Hướng nhìn <span>{direction} · {heading}°</span>
        <input type="range" min="0" max="359" value={heading}
          aria-label="Hướng nhìn" aria-valuetext={direction + " " + heading + "°"}
          onChange={event => mapRef.current.setBearing(event.target.valueAsNumber)} />
      </label>
      <footer>
        <button type="button" onClick={() => mapRef.current.easeTo({ bearing: 180 })}>Nhìn về Nam</button>
        <button type="button" onClick={() => mapRef.current.resetNorth()}>Đặt lại hướng Bắc</button>
      </footer>
    </section>
  );
}

export default function App({ directory }) {
  const { pitch: footballPitch, map: metadata } = directory;
  const villageName = "Thôn " + metadata.name;
  const [live, setLive] = useState(null);
  const session = useRef(null);
  const preview = useRef(null);
  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const compassRef = useRef(null);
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
  const [unlocated, setUnlocated] = useState([]);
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
  }, [places, search, unlocated]);

  useEffect(() => {
    const features = directory.parcels.map((parcel, index) =>
      withHouseLabel(parcelFeature(parcel), index, directory));
    setUnlocated(directory.unlocated);
    const points = directory.gates.concat(directory.qrPoints ?? []).map((feature, index) => ({
      ...feature,
      id: features.length + index + 1,
      properties: { ...feature.properties, label: String(feature.properties.Name || "Chưa xác định"),
        infoTitle: feature.properties.kind === "qr" ? "Thông tin điểm QR" : "Thông tin cổng chào" },
    }));
    setPlaces([...features, ...points, footballPitch].filter(Boolean));
  }, [directory, footballPitch]);

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;

    maplibregl.setWorkerUrl(import.meta.env.BASE_URL + "maplibre-gl-worker.mjs");

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: MAP_STYLE,
      center: metadata.center,
      zoom: 14.5,
      pitch: 55,
      bearing: 0,
      maxPitch: 70,
      minZoom: 12,
      maxZoom: 20,
      attributionControl: { compact: true },
    });

    mapRef.current = map;
    const updateCompass = () => {
      if (compassRef.current) {
        compassRef.current.style.transform = `rotate(${-map.getBearing()}deg)`;
      }
    };
    map.on("rotate", updateCompass);
    updateCompass();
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
      map.off("rotate", updateCompass);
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
    const features = places.filter(place => place !== footballPitch && place.geometry.type === "Polygon");
    const points = places.filter(place => place.geometry.type === "Point");
    const placesById = new Map(places.map(place => [place.id, place]));
    const field = features.find(f => f.properties.kind === "field");
    const cemetery = features.find(f => f.properties.kind === "cemetery");
    const houses = features.filter(f => f !== field && f !== cemetery);
    if (!addPlaceLayersToMap(map, houses, points)) return;

    addPitch(map, field, footballPitch);
    const interactiveLayers = ["pitch", "pitch-label", "gate-markers", "qr-markers", "house-labels", "houses-markers"];
    if (cemetery) {
      addCemetery(map, cemetery, pointInPolygon);
      interactiveLayers.push("cemetery", "cemetery-label");
    }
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

    addVillage(map, houses, directory.lines);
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
      }) ?? [footballPitch, ...features].filter(Boolean).find((feature) =>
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

    const isLandmark = !isPoint && Boolean(feature.properties.kind);
    const isHouse = !isPoint && feature !== footballPitch && !isLandmark;
    selectedIdRef.current = isHouse ? placeId : null;
    if (isHouse) {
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
      number: isHouse || isLandmark ? feature.properties.number || "Chưa xác định" : null,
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
        <span>{villageName}</span>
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
                    {feature.properties.detail || villageName}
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
            <span className="house-panel-kicker">{villageName}</span>
            <h2>{selectedHouse.name.split(" · ")[0]}</h2>
            {selectedHouse.detail && <p>{selectedHouse.detail}</p>}
            {selectedHouse.id !== "gps" && <p>Vị trí: {metadata.address}</p>}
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
            <HouseQr baseUrl={metadata.url} key={selectedHouse.id} house={selectedHouse} mapRef={mapRef} />
          </div>}
        </aside>
      )}

      <CompassPanel mapRef={mapRef} />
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
                camera.center = metadata.overview ?? metadata.center;
                camera.zoom = 18.7;
              }
              map.easeTo(camera);
            }
          }}>
          3D Mô Phỏng
        </button>
        <button
          className="compass"
          type="button"
          disabled={!mapReady}
          aria-label="La bàn, chỉnh độ nghiêng và hướng nhìn"
          title="Chỉnh độ nghiêng và hướng nhìn"
          popoverTarget="compass-panel"
        >
          <svg ref={compassRef} viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="17" stroke="#cbd5e1" strokeWidth="1" />
            <path d="M18 3 24 18 18 16 12 18Z" fill="#dc2626" />
            <path d="M18 33 24 18 18 20 12 18Z" fill="#334155" />
          </svg>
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
