/**
 * Writes convex/_generated without a deployment, so CI and a fresh clone can
 * typecheck and test. `npx convex dev` rewrites the same files.
 */
import { createRequire } from "node:module";
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";

const require = createRequire(import.meta.url);
const root = new URL("../convex/", import.meta.url).pathname;
const templates = join(root, "../node_modules/convex/dist/cjs/cli/codegen_templates");
const { apiCodegen } = require(join(templates, "api.js"));
const { serverCodegen } = require(join(templates, "server.js"));

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (e.name === "_generated" ? [] : walk(join(dir, e.name))) : [relative(root, join(dir, e.name))]);
const modules = walk(root).filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts") && !f.includes(".test.") && !["schema.ts", "convex.config.ts", "auth.config.ts"].includes(f)).sort();

// Mounted components and where their types live. Keep in step with convex.config.ts.
const components = {
  auth: "@convex-dev/auth/_generated/component.js",
  authPassword: "@convex-dev/auth/components/password/_generated/component.js",
  authUsername: "@convex-dev/auth/components/username/_generated/component.js",
  photon: "@photon-ai/convex/_generated/component.js",
  rateLimiter: "@convex-dev/rate-limiter/_generated/component.js",
  investigations: "@convex-dev/workpool/_generated/component.js",
  staticHosting: "@convex-dev/static-hosting/_generated/component.js",
};
const config = readFileSync(join(root, "convex.config.ts"), "utf8");
if ((config.match(/app\.use\(/g) ?? []).length !== Object.keys(components).length) throw new Error("scripts/codegen.mjs is out of step with convex.config.ts");

const out = join(root, "_generated");
mkdirSync(out, { recursive: true });
const api = apiCodegen(modules);
const server = serverCodegen({ envVars: undefined });
const tidy = (s) => s.replace(/^ {2}/gm, (m, i, all) => (all[i - 1] === "\n" ? "" : m));
writeFileSync(join(out, "api.d.ts"), `${tidy(api.DTS)}
export declare const components: {
${Object.entries(components).map(([n, p]) => `  ${n}: import("${p}").ComponentApi<"${n}">;`).join("\n")}
};
`);
writeFileSync(join(out, "api.js"), tidy(api.JS).replace("import { anyApi }", "import { anyApi, componentsGeneric }") + "export const components = componentsGeneric();\n");
writeFileSync(join(out, "server.d.ts"), server.DTS);
writeFileSync(join(out, "server.js"), server.JS);
writeFileSync(join(out, "dataModel.d.ts"), `/* eslint-disable */
/**
 * Generated data model types.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run \`npx convex dev\`.
 * @module
 */

import type { DataModelFromSchemaDefinition, DocumentByName, TableNamesInDataModel, SystemTableNames } from "convex/server";
import type { GenericId } from "convex/values";
import schema from "../schema.js";

export type TableNames = TableNamesInDataModel<DataModel>;
export type Doc<TableName extends TableNames> = DocumentByName<DataModel, TableName>;
export type Id<TableName extends TableNames | SystemTableNames> = GenericId<TableName>;
export type DataModel = DataModelFromSchemaDefinition<typeof schema>;
`);
console.log(`wrote ${modules.length} modules to convex/_generated`);
