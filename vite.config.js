import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const version = Date.now().toString(36);

const slug = process.env.VITE_MAP_SLUG || "comy-cuatung";
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || ["api", "quan-tri", "build", "storage"].includes(slug)) {
  throw new Error("Slug bản đồ không hợp lệ");
}

export default defineConfig(({ command }) => ({
  base: command === "build" ? `/${slug}/` : "/",
  build: { outDir: `backend/public/${slug}` },
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
  preview: { proxy: { "/api": "http://127.0.0.1:8000" } },
  plugins: [
    react(),
    {
      name: "version-entry-script",
      apply: "build",
      transformIndexHtml: {
        order: "post",
        handler(html) {
          return html.replace(/(<script\b[^>]*\bsrc="[^"]*\/assets\/[^"]+\.js)"/g, `$1?v=${version}"`);
        },
      },
    },
  ],
}));
