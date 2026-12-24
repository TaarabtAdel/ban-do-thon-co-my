export function normalize(text) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim().replace(/\s+/g, " ");
}

export async function loadMap(slug) {
  const response = await fetch(`/api?slug=${encodeURIComponent(slug)}`, {
    cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`API bản đồ: ${response.status}`);
  const data = await response.json();
  const rows = data.households;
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
  return { ...data, residents, unlocated };
}
