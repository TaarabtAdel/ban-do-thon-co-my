// Local metre coordinates at 17° N. Geometry is illustrative, never used for routing.
const east = 106480,
  north = 110670;
const roofs = ["#b95438", "#7996aa", "#b5c1c4", "#975047", "#698698"];
const leaves = ["#4b873d", "#80a84b", "#589646", "#387951"];

function inside(ring, [x, y]) {
  let hit = false;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = ring[i - 1],
      [c, d] = ring[i];
    if (b > y !== d > y && x < a + ((y - b) * (c - a)) / (d - b)) hit = !hit;
  }
  return hit;
}

export function villageGeometry(lots) {
  const features = [];
  for (const { id, geometry, properties } of lots) {
    if (properties?.skipBuilding) continue;
    const [ring] = geometry.coordinates;
    const [lng, lat] = ring[0];
    const local = ring.map(([x, y]) => [(x - lng) * east, (y - lat) * north]);
    // Align the roof ridge with the longest boundary.
    let length = 0,
      cos = 1,
      sin = 0;
    for (let i = 1; i < local.length; i++) {
      const dx = local[i][0] - local[i - 1][0],
        dy = local[i][1] - local[i - 1][1];
      const size = Math.hypot(dx, dy);
      if (size > length) {
        length = size;
        cos = dx / size;
        sin = dy / size;
      }
    }
    const lot = local.map(([x, y]) => [x * cos + y * sin, y * cos - x * sin]);
    const xs = lot.map((p) => p[0]),
      ys = lot.map((p) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs),
      h = Math.max(...ys) - Math.min(...ys);
    let cx = Math.min(...xs) + w / 2,
      cy = Math.min(...ys) + h / 2;
    function add(points, color, base, top, offset = 0) {
      const path = points.map(([x, y]) => [
        lng + (x * cos - y * sin + offset) / east,
        lat + (x * sin + y * cos - offset) / north,
      ]);
      path.push(path[0]);
      features.push({
        type: "Feature",
        id,
        properties: { color, base, top },
        geometry: { type: "Polygon", coordinates: [path] },
      });
    }
    const rect = (a, b) => [
      [cx - a, cy - b],
      [cx + a, cy - b],
      [cx + a, cy + b],
      [cx - a, cy + b],
    ];
    let a = Math.min(8, w * 0.32),
      b = Math.min(5, h * 0.27);
    // A concave parcel may have too little room at its bounding-box center.
    // Try nearby centers before shrinking the roof further.
    const centerX = cx, centerY = cy;
    const fits = () => rect(a, b).every(([x, y]) =>
      inside(lot, [x, y]) && inside(lot, [cx, y]) && inside(lot, [x, cy])
    ) && inside(lot, [cx, cy]);
    while (Math.min(a, b) >= 1.1) {
      cx = centerX;
      cy = centerY;
      if (fits()) break;
      if (lot.length > 5) {
        const offsets = [0, -0.125, 0.125, -0.25, 0.25];
        if (offsets.some(dx => offsets.some(dy => {
          cx = centerX + dx * w;
          cy = centerY + dy * h;
          return fits();
        }))) break;
      }
      a *= 0.88;
      b *= 0.88;
    }
    if (Math.min(a, b) < 1.1) continue;
    const height = id % 7 === 0 ? 6.6 : 3.7;
    const roof = roofs[id % roofs.length];
    add(rect(a, b), "#253723", 0, 0, height * 0.45);
    add(rect(a - 0.28, b - 0.28), "#f5e6cc", 0, height);
    for (let i = 0; i < 5; i++) {
      add(
        rect(a, b * (1 - i * 0.2)),
        roof,
        height + i * 0.26,
        height + (i + 1) * 0.26,
      );
    }
    let seed = id;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const trees = [];
    for (let i = 0; i < 40 && trees.length < Math.min(7, (w * h) / 75); i++) {
      const x = cx + (random() - 0.5) * w,
        y = cy + (random() - 0.5) * h;
      const r = 1 + random() * 1.5;
      if (Math.abs(x - cx) < a + r && Math.abs(y - cy) < b + r) continue;
      if (trees.some(([u, v, s]) => Math.hypot(x - u, y - v) < 0.9 * (s + r)))
        continue;
      const circle = (radius) =>
        Array.from({ length: 10 }, (_, j) => {
          const angle = (j * Math.PI) / 5;
          return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
        });
      if (!circle(r * 0.65).every((p) => inside(lot, p))) continue;
      trees.push([x, y, r]);
      const green = leaves[(id + i) % leaves.length];
      add(circle(r), "#253723", 0, 0, r);
      add(circle(0.23), "#785234", 0, 1.8);
      add(circle(r), green, 1.6, 1.6 + r);
      add(circle(r * 0.76), green, 1.6 + r, 1.6 + r * 1.55);
      add(circle(r * 0.43), green, 1.6 + r * 1.55, 1.6 + r * 1.78);
    }
  }
  return { type: "FeatureCollection", features };
}

const palettes = new WeakMap();

export function addVillage(map, lots, lines) {
  const colors = {
    Background: "#cedca6",
    Residential: "#d6d9b2",
    Landcover: "#98bc78",
    Forest: "#6ca561",
    Water: "#54a7c9",
    "Water shadow": "#398eaf",
    Building: "#b4ab94",
    "Building top": "#ede2ca",
  };
  const palette = [];
  for (const [id, color] of Object.entries(colors)) {
    if (!map.getLayer(id)) continue;
    const key = id === "Background" ? "background-color" : "fill-color";
    palette.push({ id, key, color, original: map.getPaintProperty(id, key) });
  }
  palettes.set(map, palette);
  map.addSource("village", {
    type: "geojson",
    data: villageGeometry(lots),
    maxzoom: 19,
    tolerance: 0.15,
  });
  map.addSource("village-lines", {
    type: "geojson",
    data: {
      ...lines,
      features: lines.features.map(feature =>
        feature.properties?.kind === "street"
          ? { ...feature, properties: { ...feature.properties, class: "minor" } }
          : feature
      ),
    },
  });
  // Draw both local layers below the base road surface so junctions stay open.
  const baseLayers = map.getStyle().layers;
  const beforeRoad = map.getLayer("Road network") ? "Road network" : "houses-markers";
  for (const [id, base, color, widths] of [
    ["street-casing", "Road network outline", "#d9d9d9", [3, 6, 18]],
    ["street-surface", "Road network", "#ffffff", [2, 4, 16]],
  ]) {
    const paint = baseLayers.find(layer => layer.id === base)?.paint;
    map.addLayer({
      id,
      type: "line",
      source: "village-lines",
      minzoom: 12,
      filter: ["==", ["get", "kind"], "street"],
      layout: { "line-cap": "butt", "line-join": "round" },
      paint: paint || {
        "line-color": color,
        "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0, 14, widths[0], 16, widths[1], 20, widths[2]],
      },
    }, beforeRoad);
  }
  map.addLayer(
    {
      id: "village-lines",
      type: "line",
      source: "village-lines",
      filter: ["!=", ["get", "kind"], "street"],
      paint: {
        "line-color": "#c34032",
        "line-width": 2,
        "line-dasharray": [4, 2],
        "line-opacity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          15,
          0.85,
          18,
          0.24,
        ],
      },
    },
    "houses-markers",
  );
  map.addLayer(
    {
      id: "gardens",
      type: "fill",
      source: "houses",
      paint: {
        "fill-color": [
          "case",
          ["boolean", ["feature-state", "selected"], false],
          "#ef9a32",
          "#b5cf91",
        ],
        "fill-opacity": 0.86,
      },
    },
    "houses-outline",
  );
  map.addLayer(
    {
      id: "shadows",
      type: "fill",
      source: "village",
      minzoom: 16,
      filter: ["==", ["get", "top"], 0],
      paint: { "fill-color": "#1d3828", "fill-opacity": 0.24 },
    },
    "houses-markers",
  );
  map.addLayer(
    {
      id: "models",
      type: "fill-extrusion",
      source: "village",
      minzoom: 15,
      filter: [">", ["get", "top"], 0],
      paint: {
        "fill-extrusion-color": ["get", "color"],
        "fill-extrusion-height": ["get", "top"],
        "fill-extrusion-base": ["get", "base"],
      },
    },
    "houses-markers",
  );
}

export function setVillage(map, enabled) {
  for (const { id, key, color, original } of palettes.get(map)) {
    map.setPaintProperty(id, key, enabled ? color : original);
  }
  for (const id of ["gardens", "models", "shadows", "village-lines"]) {
    map.setLayoutProperty(id, "visibility", enabled ? "visible" : "none");
  }
  map.setLayoutProperty(
    "houses-fill",
    "visibility",
    enabled ? "none" : "visible",
  );
  map.setPaintProperty(
    "houses-outline",
    "line-color",
    enabled ? "#428557" : "#76513f",
  );
}
