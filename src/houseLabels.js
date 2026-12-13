// Số nhà được hiện nhãn ngay khi xem toàn thôn.
const featured = new Set([27, 470, 431, 213, 275]);

// Điền tên theo số nhà, ví dụ 351: "Hộ ông Nguyễn Văn A".
const names = {
  27: "",
  470: "",
  431: "",
  213: "",
  275: "",
};

export function withHouseLabel(feature) {
  const id = Number(feature.properties.Name);
  const label = names[id]?.trim() || `Nhà số ${id}`;
  return {
    ...feature,
    id,
    properties: { ...feature.properties, label, featured: featured.has(id) },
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
