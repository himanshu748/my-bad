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
    {
      // The headline's font, asked for before the script that needs it, so the
      // page doesn't jump when it arrives.
      name: "font-first",
      transformIndexHtml: {
        order: "post",
        handler: (_html, { bundle }) => Object.keys(bundle ?? {})
          .filter((f) => /archivo-latin-wdth-normal.*\.woff2$/.test(f))
          .map((f) => ({ tag: "link", attrs: { rel: "preload", as: "font", type: "font/woff2", href: `/${f}`, crossorigin: "" }, injectTo: "head-prepend" as const })),
      },
    },
  ],
  build: { target: "es2022", sourcemap: true },
  worker: { format: "es" },
});
