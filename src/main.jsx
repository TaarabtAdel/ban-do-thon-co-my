import React from "react";
import { createRoot } from "react-dom/client";
import "maplibre-gl/dist/maplibre-gl.css";
import "./styles.css";
import App from "./App";
import { loadMap } from "./households.js";

const root = createRoot(document.getElementById("root"));
const slug = location.pathname.split("/")[1] || import.meta.env.VITE_MAP_SLUG || "comy-cuatung";
root.render(<p role="status">Đang tải bản đồ…</p>);
loadMap(slug).then(directory => {
  document.title = "Bản đồ 2D - Thôn " + directory.map.name;
  root.render(<React.StrictMode><App directory={directory} /></React.StrictMode>);
}).catch(error => {
  console.error(error);
  root.render(<p role="alert">Không tải được bản đồ. <button onClick={() => location.reload()}>Thử lại</button></p>);
});
