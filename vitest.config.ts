import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [{
    // Convex's bundler turns a .wasm import into a compiled module. Same here.
    name: "wasm-module",
    enforce: "pre",
    load(id) {
      if (!id.endsWith(".wasm")) return null;
      const b64 = readFileSync(id).toString("base64");
      return `export default new WebAssembly.Module(Uint8Array.from(atob("${b64}"), (c) => c.charCodeAt(0)));`;
    },
  }],
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    server: { deps: { inline: ["convex-test", /@convex-dev/, /@photon-ai\/convex/, /@resvg\/resvg-wasm/, /password-hash-wasm/] } },
    testTimeout: 20_000,
    onConsoleLog: (log) => !log.includes("\"component\":\"workpool\""),
  },
});
