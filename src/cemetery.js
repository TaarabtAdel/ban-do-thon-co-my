// Ô mộ minh họa theo mét, chừa lối đi sau mỗi cụm 5 × 4.
export function addCemetery(map, site, contains) {
  const [ring] = site.geometry.coordinates;
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
  const west = Math.min(...xs), south = Math.min(...ys);
  const width = (Math.max(...xs) - west) * 106480;
  const height = (Math.max(...ys) - south) * 110670;
  const plots = [];
  for (let x = 3, i = 1; x < width; x += i++ % 5 ? 3.6 : 6) {
    for (let y = 4, j = 1; y < height; y += j++ % 4 ? 5 : 8) {
      const box = (a, b, offset = 0) =>
        [[-a,-b],[a,-b],[a,b],[-a,b],[-a,-b]].map(([dx,dy]) =>
          [west + (x + dx) / 106480, south + (y + dy + offset) / 110670]);
      if (!box(1.6, 2.3).every(([lng, lat]) => contains(lng, lat, ring))) continue;
      plots.push([box(1.1, 1.75)], [box(.85, .36, 1.24)]);
    }
  }
  map.addSource("cemetery", { type: "geojson", data: site });
  map.addLayer({
    id: "cemetery", source: "cemetery", type: "fill",
    paint: { "fill-color": "#adbd99", "fill-outline-color": "#5c7159" },
  });
  for (const [index, color] of ["#eeeade", "#75817f"].entries()) {
    const id = index ? "headstones" : "graves";
    map.addSource(id, {
      type: "geojson",
      data: { type: "MultiPolygon", coordinates: plots.filter((_, i) => i % 2 === index) },
    });
    map.addLayer({
      id, source: id, type: "fill", minzoom: index ? 17 : 15,
      paint: { "fill-color": color, "fill-outline-color": "#677471" },
    });
  }
  map.addLayer({
    id: "cemetery-label", source: "cemetery", type: "symbol",
    layout: {
      "text-field": ["get", "label"], "text-size": 14,
      "text-font": map.getLayoutProperty("house-labels", "text-font"),
    },
    paint: { "text-color": "#36453e", "text-halo-color": "#fff", "text-halo-width": 2 },
  });
}
