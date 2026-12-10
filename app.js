const CENTER = [107.08575, 17.007];
const HOUSE_FILES = [
  "Layer 1-20.geojson",
  "Layer 21-40.geojson",
  "Layer 41-60.geojson",
  "Layer 61-80.geojson",
  "Layer 81-111.geojson",
  "Layer 112-200.geojson",
  "Layer 201-230.geojson"
];
const DATA_ROOT = "./Thôn Cổ Mỹ (2)/";

const map = new maplibregl.Map({
  container: "map",
  style: {
    version: 8,
    sources: {
      osm: {
        type: "raster",
        tiles: [
          "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        ],
        tileSize: 256,
        attribution: "&copy; OpenStreetMap contributors"
      }
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": "#eef1f4" } },
      {
        id: "osm",
        type: "raster",
        source: "osm",
        paint: {
          "raster-saturation": -0.75,
          "raster-contrast": -0.12,
          "raster-brightness-min": 0.12,
          "raster-brightness-max": 0.96,
          "raster-opacity": 0.72
        }
      }
    ]
  },
  center: CENTER,
  zoom: 14.5,
  pitch: 0,
  bearing: 0,
  attributionControl: true
});

map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "bottom-right");

let houseFeatures = [];
let highlightedId = null;

function asFeatureCollection(features) {
  return { type: "FeatureCollection", features };
}

function polygonArea(feature) {
  const ring = feature.geometry.coordinates?.[0];
  if (!ring) return null;
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(area) * 111320 * 111320 * Math.cos((17.007 * Math.PI) / 180);
}

async function loadData() {
  const houseCollections = await Promise.all(
    HOUSE_FILES.map(file =>
      fetch(DATA_ROOT + encodeURIComponent(file)).then(r => r.json())
    )
  );

  houseFeatures = houseCollections.flatMap(collection =>
    collection.features
      .filter(feature => feature.geometry?.type === "Polygon")
      .map(feature => ({
        ...feature,
        id: Number(feature.properties.Name)
      }))
  );

  map.addSource("houses", {
    type: "geojson",
    data: asFeatureCollection(houseFeatures)
  });

  map.addLayer({
    id: "houses-fill",
    type: "fill",
    source: "houses",
    paint: {
      "fill-color": [
        "case",
        ["boolean", ["feature-state", "selected"], false], "#7fa7c5",
        "#bf7a3e"
      ],
      "fill-opacity": [
        "case",
        ["boolean", ["feature-state", "selected"], false], 0.95,
        0.88
      ]
    }
  });
  map.addLayer({
    id: "houses-outline",
    type: "line",
    source: "houses",
    paint: {
      "line-color": "#4e6c7e",
      "line-width": 1.1,
      "line-opacity": 0.8
    }
  });

  setupInteractions();
  fitToData();
}

function fitToData() {
  const bounds = new maplibregl.LngLatBounds();
  houseFeatures.forEach(feature => {
    const coords = feature.geometry.coordinates;
    if (feature.geometry.type === "Polygon") {
      coords.flat().forEach(coord => bounds.extend(coord));
    }
  });
  if (!bounds.isEmpty()) {
    map.fitBounds(bounds, { padding: 90, maxZoom: 16.2, duration: 800 });
  }
}

function setupInteractions() {
  map.on("mouseenter", "houses-fill", () => {
    map.getCanvas().style.cursor = "pointer";
  });
  map.on("mouseleave", "houses-fill", () => {
    map.getCanvas().style.cursor = "";
  });

  map.on("click", "houses-fill", event => {
    const feature = event.features[0];
    selectHouse(feature);
  });

  const search = document.getElementById("search");
  const clear = document.getElementById("clear-search");
  const results = document.getElementById("search-results");

  search.addEventListener("input", () => {
    const value = search.value.trim().toLowerCase();
    clear.style.display = value ? "block" : "none";
    if (!value) {
      results.style.display = "none";
      return;
    }

    const matches = houseFeatures
      .filter(feature => String(feature.properties.Name).toLowerCase().includes(value))
      .slice(0, 12);

    results.innerHTML = "";
    matches.forEach(feature => {
      const button = document.createElement("button");
      button.className = "search-result";
      button.type = "button";
      button.textContent = `Nhà số ${feature.properties.Name}`;
      button.addEventListener("click", () => {
        search.value = `Nhà số ${feature.properties.Name}`;
        results.style.display = "none";
        selectHouse(feature);
      });
      results.appendChild(button);
    });
    results.style.display = matches.length ? "block" : "none";
  });

  clear.addEventListener("click", () => {
    search.value = "";
    clear.style.display = "none";
    results.style.display = "none";
    search.focus();
  });
}

function selectHouse(feature) {
  if (!feature) return;

  if (highlightedId !== null) {
    map.setFeatureState({ source: "houses", id: highlightedId }, { selected: false });
  }
  const id = Number(feature.properties.Name);
  highlightedId = id;
  map.setFeatureState({ source: "houses", id }, { selected: true });

  const ring = feature.geometry.coordinates?.[0];
  if (ring) {
    const bounds = ring.reduce((b, coord) => b.extend(coord), new maplibregl.LngLatBounds(ring[0], ring[0]));
    map.fitBounds(bounds, { padding: 150, maxZoom: 17.8, duration: 700 });
  }

  const area = polygonArea(feature);
  document.getElementById("panel-name").textContent = `Nhà số ${feature.properties.Name}`;
  document.getElementById("panel-id").textContent = String(feature.properties.Name);
  document.getElementById("panel-area").textContent = area
    ? `${Math.round(area).toLocaleString("vi-VN")} m²`
    : "Diện tích chưa xác định";
  document.getElementById("panel-close").parentElement.classList.add("open");
}

document.getElementById("panel-close").addEventListener("click", () => {
  document.querySelector(".map-panel").classList.remove("open");
  if (highlightedId !== null) {
    map.setFeatureState({ source: "houses", id: highlightedId }, { selected: false });
  }
  highlightedId = null;
});

document.getElementById("locate").addEventListener("click", fitToData);

map.on("load", () => {
  loadData().catch(error => {
    console.error(error);
    alert("Không thể tải dữ liệu bản đồ. Vui lòng chạy trang bằng máy chủ web.");
  });
});
