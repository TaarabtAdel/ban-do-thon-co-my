import records from "./tan-an.json";

export function normalize(text) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim().replace(/\s+/g, " ");
}

export async function loadHouseholds() {
  const url = import.meta.env.VITE_HOUSEHOLDS_API ?? (import.meta.env.DEV ? "http://127.0.0.1:8000/api/households" : "");
  let rows;
  let parcels = [];
  if (url) {
    try {
      const endpoint = new URL(url, location.href);
      endpoint.searchParams.set("map", "1");
      const response = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(6000) });
      if (!response.ok) throw new Error(response.statusText);
      const result = await response.json();
      rows = result.households ?? result;
      parcels = result.parcels ?? [];
      if (!Array.isArray(rows)) rows = null;
    } catch (error) {
      console.warn("Không tải được danh sách hộ dân, dùng dữ liệu tĩnh", error);
    }
  }
  const managed = !!rows;
  rows ??= Object.entries(records).flatMap(([road, entries]) =>
    entries.map(([name, numbers]) => ({ name, numbers, area: "Tân An", road: road === "unknown" ? null : road }))
  );
  const residents = new Map();
  const unlocated = [];
  for (const { name, numbers, area, road } of rows) {
    const label = [`Hộ: ${name}`, road && `Đường ${road}`, area].filter(Boolean).join(" · ");
    if (!numbers.length) unlocated.push(label);
    for (const key of numbers.map(String)) {
      if (!residents.has(key)) residents.set(key, []);
      residents.get(key).push(label);
    }
  }
  return { managed, residents, unlocated, parcels };
}
