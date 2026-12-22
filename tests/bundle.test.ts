import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, it } from "vitest";

/** Vitest loads .wasm its own way, so this bundles the baker with Convex's own plugin and runs the result. */
it("bakes a cake when bundled the way Convex bundles it", async () => {
  const esbuild = createRequire(resolve("node_modules/convex/package.json"))("esbuild") as {
    build(options: Record<string, unknown>): Promise<unknown>;
  };
  const { wasmPlugin } = (await import(/* @vite-ignore */ pathToFileURL(resolve("node_modules/convex/dist/esm/bundler/wasm.js")).href)) as { wasmPlugin: unknown };
  const dir = mkdtempSync(join(tmpdir(), "mybad-"));
  try {
    const outfile = join(dir, "cake.mjs");
    await esbuild.build({
      entryPoints: ["convex/cake.ts"], outfile, bundle: true, platform: "node", format: "esm", target: "esnext",
      conditions: ["convex", "module"], plugins: [wasmPlugin], logLevel: "silent",
      banner: { js: 'import { createRequire } from "node:module"; const require = createRequire("/");' },
    });
    const { bakePng } = (await import(/* @vite-ignore */ pathToFileURL(outfile).href)) as typeof import("../convex/cake");
    const png = await bakePng("Sorry about checkout", "red", "seed");
    expect(new TextDecoder().decode(png.slice(1, 4))).toBe("PNG");
    expect(png.length).toBeGreaterThan(20_000);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
