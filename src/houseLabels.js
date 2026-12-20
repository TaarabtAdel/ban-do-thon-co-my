import { residents } from "./households.js";

export function withHouseLabel(feature, index) {
  const { Name, HouseNumber, featured, standaloneLabel, approximate } = feature.properties;
  const name = String(Name ?? "").trim();
  const numericName = /^\d+(?:\.\d+)?$/.test(name) ? name.replace(/\.0+$/, "") : "";
  const number = String(HouseNumber ?? numericName);
  const household = numericName ? "" : name.replace(/^Hộ\s*:\s*/i, "");
  const resident = residents.get(Number(number))?.[0];
  const label = household
    ? (standaloneLabel ? household : `Hộ: ${household}`)
    : resident || (number ? `Nhà số ${number}` : "Chưa xác định");
  const detail = [
    household && resident && resident.split(" · ").slice(1).join(" · "),
    approximate && "Ranh giới ước lượng",
  ].filter(Boolean).join(" · ");
  const mapLabel = label.replace(/ · Tân An$/, "");
  return {
    ...feature,
    // Hai thửa có thể trùng tên. ID chỉ dùng trong phiên bản đồ hiện tại.
    id: index + 1,
    properties: { ...feature.properties, label, mapLabel, number, detail, featured: featured === true },
  };
}

export const labelLayout = {
  "symbol-sort-key": ["case", ["get", "featured"], 0, 1],
  "text-field": ["get", "mapLabel"],
  "text-size": ["interpolate", ["linear"], ["zoom"], 14, 12, 19, 15],
  "text-anchor": "bottom",
  "text-offset": [0, -1.2],
  "text-max-width": 10,
  // Giảm khoảng cách khi màn hình nhỏ phải thu xa để xem toàn thôn.
  "text-padding": ["interpolate", ["linear"], ["zoom"], 13, 2, 14, 7, 15, 13, 17, 6, 19, 3],
  "text-allow-overlap": false,
};
