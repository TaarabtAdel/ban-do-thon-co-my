export function withHouseLabel(feature, index) {
  const { Name, featured } = feature.properties;
  const name = String(Name ?? "").trim();
  const number = /^\d+(?:\.0+)?$/.test(name) ? name.replace(/\.0+$/, "") : "";
  const label = number ? `Nhà số ${number}` : name || "Chưa xác định";
  return {
    ...feature,
    // Hai thửa có thể trùng tên. ID chỉ dùng trong phiên bản đồ hiện tại.
    id: index + 1,
    properties: { ...feature.properties, label, number, featured: featured === true },
  };
}

export const labelLayout = {
  "symbol-sort-key": ["case", ["get", "featured"], 0, 1],
  "text-field": [
    "step", ["zoom"],
    ["case", ["get", "featured"], ["get", "label"], ""],
    17, ["get", "label"],
  ],
  "text-size": ["interpolate", ["linear"], ["zoom"], 14, 12, 19, 15],
  "text-anchor": "bottom",
  "text-offset": [0, -1.2],
  "text-max-width": 10,
  "text-padding": 5,
  "text-optional": true,
  "text-allow-overlap": false,
};
