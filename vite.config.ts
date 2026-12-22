import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** Link previews need a full address, so the build is told where it will live. */
const site = (process.env.SITE_URL ?? "").replace(/\/$/, "");

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    { name: "site-url", transformIndexHtml: (html) => html.replaceAll("__SITE__", site) },
  ],
  build: { target: "es2022", sourcemap: true },
  worker: { format: "es" },
});
