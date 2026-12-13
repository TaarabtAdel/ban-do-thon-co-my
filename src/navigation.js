import { permissionMessage } from "./location.js";

export async function fetchRoute(origin, destination, signal) {
  const points = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
  const response = await fetch(`https://router.project-osrm.org/route/v1/driving/${points}?steps=true&geometries=geojson&overview=full`, { signal });
  if (!response.ok) throw new Error("Không thể lấy tuyến đường");
  const route = (await response.json()).routes?.[0];
  if (!route) throw new Error("Không tìm thấy tuyến đường");
  return route;
}

// Project nearby coordinates onto a local plane in metres.
function delta(a, b) {
  return [(a[0] - b[0]) * 111320 * Math.cos(b[1] * Math.PI / 180), (a[1] - b[1]) * 111320];
}

export function progress(steps, point, previous = 0) {
  let best, offset = 0, elapsed = 0;
  for (const [index, step] of steps.entries()) {
    const line = step.geometry.coordinates;
    let length = 0;
    const segments = [];
    for (let i = 1; i < line.length; i++) {
      const [x,y] = delta(line[i], line[i-1]);
      const size = Math.hypot(x,y);
      if (!size) continue;
      const [u,v] = delta(point, line[i-1]);
      const t = Math.max(0, Math.min(1, (u*x + v*y)/(size*size)));
      segments.push({ along: length + t*size, gap: Math.hypot(u-t*x,v-t*y) });
      length += size;
    }
    for (const {along, gap} of segments) {
      const fraction = along / length;
      const travelled = offset + step.distance * fraction;
      const score = gap + Math.min(25, Math.abs(travelled - previous) * .04);
      if (!best || score < best.score) {
        best = { index, score, gap, travelled, elapsed: elapsed + fraction * step.duration,
          next: (1-fraction)*step.distance };
      }
    }
    offset += step.distance;
    elapsed += step.duration;
  }
  return best;
}

export function navigate(destination, format, update, move, draw) {
  let watch, route, previous = 0, misses = 0, retry = 0, stopped = false;
  let muted = false, spoken = "", pending = false, lastFix, timeout;
  const controller = new AbortController();
  const synth = window.speechSynthesis;
  const voice = Boolean(synth && window.SpeechSynthesisUtterance);
  let state = { voice, muted };
  function show(change) {
    state = { ...state, ...change };
    update(state);
  }
  function say(message) {
    if (!voice || muted) return;
    synth.cancel();
    const speech = new SpeechSynthesisUtterance(message);
    speech.lang = "vi-VN";
    speech.onerror = e => {
      if (!stopped && !muted && !["interrupted","canceled"].includes(e.error)) {
        show({ warning: "Không phát được giọng nói. Kiểm tra giọng tiếng Việt trên máy." });
      }
    };
    synth.speak(speech);
  }
  function stop() {
    stopped = true;
    clearTimeout(timeout);
    if (watch != null) navigator.geolocation.clearWatch(watch);
    controller.abort();
    synth?.cancel();
  }
  function finish(message, arrived = false) {
    stop();
    show({ message, done: true, distance: undefined });
    if (arrived) say(message);
  }
  function pause(message) {
    lastFix = null;
    synth?.cancel();
    show({ message, distance: undefined });
  }
  async function fix({ coords, timestamp }) {
    if (stopped) return;
    if (coords.accuracy > 40 || Date.now() - timestamp > 15000) {
      pause("Đang chờ GPS chính xác hơn. Hãy bật Vị trí chính xác và ra nơi thoáng.");
      return;
    }
    clearTimeout(timeout);
    timeout = setTimeout(() => pause("Đang chờ cập nhật GPS…"), 20000);
    const point = [coords.longitude, coords.latitude];
    lastFix = point;
    move(point, coords.heading, coords.speed);
    if (pending) return;
    let match = route && progress(route.legs[0].steps, point, previous);
    if (match && match.gap > Math.max(32, coords.accuracy * 1.5)) {
      show({ message: "Đang kiểm tra vị trí trên tuyến…", distance: undefined });
      if (++misses < 3) return;
      route = null;
    }
    if (!route) {
      if (Date.now() < retry) return;
      pending = true;
      show({ message: misses ? "Đang tính lại tuyến đường…" : "Đang tính đường từ GPS…", distance: undefined });
      try {
        route = await fetchRoute({ lng: point[0], lat: point[1] }, destination, controller.signal);
        if (stopped) return;
        draw(route.geometry);
        previous = 0;
        spoken = "";
        if (!lastFix) return;
        match = progress(route.legs[0].steps, lastFix);
      } catch {
        if (!stopped) show({ message: "Không lấy được tuyến. Đang chờ thử lại…" });
        return;
      } finally {
        pending = false;
        retry = Date.now() + 10000;
      }
    }
    const end = route.geometry.coordinates.at(-1);
    if (!match || (route.distance - match.travelled <= 18 && Math.hypot(...delta(lastFix,end)) <= 20)) {
      const far = Math.hypot(...delta(lastFix,[destination.lng,destination.lat])) > 40;
      finish(far ? "Đã hết tuyến đường. Xem vị trí nhà trên bản đồ." : "Đã đến gần " + destination.name, true);
      return;
    }
    if (match.gap > 60) {
      show({ message: "Chưa xác định được vị trí trên tuyến." });
      return;
    }
    misses = 0;
    previous = match.travelled;
    const next = route.legs[0].steps[match.index+1];
    const action = !next || next.maneuver.type === "arrive" ? "Đến cuối tuyến" : format(next).instruction;
    const metres = Math.round(match.next);
    const message = metres <= 15 ? action : `Sau ${metres} m, ${action.toLowerCase()}`;
    show({ message, distance: Math.max(0,Math.round(route.distance - previous)),
      minutes: Math.max(1,Math.round((route.duration - match.elapsed)/60)) });
    const key = match.index + "-" + (metres <= 15 ? 0 : metres <= 100 ? 1 : 2);
    if (spoken !== key) {
      spoken = key;
      say(message.replace(" m,", " mét,"));
    }
  }
  if (!window.isSecureContext || !navigator.geolocation) {
    finish("GPS cần HTTPS và trình duyệt hỗ trợ vị trí.");
  } else {
    show({ message: "Đang lấy vị trí GPS…" });
    say("Bắt đầu dẫn đường");
    watch = navigator.geolocation.watchPosition(fix, error => {
      if (stopped) return;
      if (error.code === 1) finish(permissionMessage);
      else pause("Chưa có tín hiệu GPS. Đang chờ vị trí…");
    }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 });
  }
  return { stop, toggle() {
    muted = !muted;
    show({ muted, warning: "" });
    if (muted) synth.cancel();
    else say(state.message);
  }};
}
