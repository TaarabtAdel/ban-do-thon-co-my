import records from "./tan-an.json";

export function normalize(text) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim().replace(/\s+/g, " ");
}

export const residents = new Map();
export const unlocated = [];
for (const [road, rows] of Object.entries(records)) {
  for (const [name, numbers] of rows) {
    const label = [`Hộ: ${name}`, road !== "unknown" && `Đường ${road}`, "Tân An"].filter(Boolean).join(" · ");
    if (!numbers.length) unlocated.push(label);
    for (const number of numbers) {
      if (!residents.has(number)) residents.set(number, []);
      residents.get(number).push(label);
    }
  }
}
