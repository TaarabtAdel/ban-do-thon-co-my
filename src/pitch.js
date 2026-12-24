// Nội suy các vạch minh họa theo hai cạnh dài của sân.
function position(corners, x, y) {
  const [nw, sw, se, ne] = corners;
  return nw.map((_, i) =>
    (1 - x) * ((1 - y) * nw[i] + y * sw[i]) +
    x * ((1 - y) * ne[i] + y * se[i])
  );
}

export function addPitch(map, field, pitch) {
  const features = [pitch, field].filter(Boolean);
  map.addSource("pitch", { type: "geojson", data: { type: "FeatureCollection", features } });
  map.addLayer({
    id: "pitch", source: "pitch", type: "fill",
    paint: { "fill-color": "#43985b", "fill-outline-color": "#236941" },
  });

  const lines = [
    [[.05,.03],[.95,.03],[.95,.97],[.05,.97],[.05,.03]],
    [[.05,.5],[.95,.5]],
    Array.from({ length: 49 }, (_, i) => {
      const angle = i * Math.PI / 24;
      return [.5 + .15 * Math.cos(angle), .5 + .072 * Math.sin(angle)];
    }),
  ];
  for (const end of [.03, .97]) {
    for (const [left, depth] of [[.2, .14], [.36, .05]]) {
      const inner = end < .5 ? end + depth : end - depth;
      lines.push([[left,end],[left,inner],[1-left,inner],[1-left,end]]);
    }
  }
  map.addSource("pitch-lines", {
    type: "geojson",
    data: {
      type: "MultiLineString",
      coordinates: features.flatMap(feature => {
        const [a, b, c, d] = feature.geometry.coordinates[0];
        // Sân 462.1 có cạnh đầu tiên là cạnh ngắn.
        const frame = feature === pitch ? [a, b, c, d] : [b, c, d, a];
        return lines.map(line => line.map(([x, y]) => position(frame, x, y)));
      }),
    },
  });
  map.addLayer({
    id: "pitch-lines", source: "pitch-lines", type: "line", minzoom: 15,
    paint: {
      "line-color": "#ffffff",
      "line-width": ["interpolate", ["linear"], ["zoom"], 15, .6, 19, 2],
    },
  });
  map.addLayer({
    id: "pitch-label", source: "pitch", type: "symbol",
    layout: {
      "text-field": ["get", "label"],
      "text-font": map.getLayoutProperty("house-labels", "text-font"),
      "text-size": 13, "text-anchor": "bottom", "text-offset": [0, -1.4],
    },
    paint: { "text-color": "#154726", "text-halo-color": "#fff", "text-halo-width": 1.5 },
  });
}
