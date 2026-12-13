import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const version = Date.now().toString(36);

export default defineConfig({
  base: "./",
  define: {
    __BUILD_VERSION__: JSON.stringify(version),
  },
  plugins: [
    react(),
    {
      name: "version-entry-script",
      apply: "build",
      transformIndexHtml: {
        order: "post",
        handler(html) {
          return html.replace(/(<script\b[^>]*\bsrc="\.\/assets\/[^"]+\.js)"/g, `$1?v=${version}"`);
        },
      },
    },
  ],
});
