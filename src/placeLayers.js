import * as maplibregl from "maplibre-gl";
import { labelLayout } from "./houseLabels.js";

export const MAP_STYLE =
  "https://api.maptiler.com/maps/dataviz-light/style.json?key=gD24Fo4QKWZcr1lYM7WT";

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

function createPointMarkerImage(isQr = false) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const color = isQr ? "#4f46b5" : "#b63b20";
  ctx.fillStyle = color;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(32, 32, 29, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fff";
  if (isQr) {
    for (const [x, y] of [[14, 14], [34, 14], [14, 34]]) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(x, y, 16, 16);
      ctx.fillStyle = color;
      ctx.fillRect(x + 4, y + 4, 8, 8);
    }
    ctx.fillStyle = "#fff";
    ctx.fillRect(34, 34, 6, 6);
    ctx.fillRect(44, 34, 6, 10);
    ctx.fillRect(34, 44, 10, 6);
  } else {
    ctx.fill(new Path2D("M10 25 L32 13 L54 25 L51 28 H13 Z M17 30 H47 V49 H41 V35 H23 V49 H17 Z"));
  }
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

export function polygonBounds(feature) {
  const ring = feature?.geometry?.coordinates?.[0];
  if (!ring) return null;

  return ring.reduce(
    (bounds, coordinate) => bounds.extend(coordinate),
    new maplibregl.LngLatBounds(ring[0], ring[0])
  );
}

export function addPlaceLayersToMap(map, features, points) {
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
    return false;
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

  const markerSize = [
    "interpolate", ["linear"], ["zoom"],
    14, 0.20,
    16, 0.28,
    18, 0.36,
  ];

  map.addLayer({
    id: "houses-markers",
    type: "symbol",
    source: "house-centers",
    layout: {
      "icon-image": "house-marker",
      "icon-size": markerSize,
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
  map.addImage("gate-marker", createPointMarkerImage(), { pixelRatio: 2 });
  map.addImage("qr-marker", createPointMarkerImage(true));
  // Giữ biểu tượng QR khi nhãn phải nhường chỗ cho tên nhà.
  map.addLayer({
    id: "qr-markers",
    type: "symbol",
    source: "gates",
    filter: ["==", ["get", "kind"], "qr"],
    layout: {
      ...labelLayout,
      "symbol-sort-key": 1,
      "text-field": ["get", "Name"],
      ...(font && { "text-font": font }),
      "text-optional": true,
      "icon-image": "qr-marker",
      "icon-size": markerSize,
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
    paint: {
      "text-color": "#4f46b5",
      "text-halo-color": "#fff",
      "text-halo-width": 2,
    },
  }, "house-labels");

  map.addLayer({
    id: "gate-markers",
    type: "symbol",
    source: "gates",
    filter: ["all", ["==", ["geometry-type"], "Point"], ["!=", ["get", "kind"], "qr"]],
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
  return true;
}
