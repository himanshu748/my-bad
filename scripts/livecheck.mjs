/**
 * Asks a deployed backend for one real apology, then removes it again.
 *
 *   node scripts/livecheck.mjs            (uses CONVEX_DEPLOY_KEY)
 *
 * The AI session is a real public one from Entire's CLI. It fails when no
 * apology comes. It warns when the words are the plain fallback, because that
 * means the model or the session couldn't be reached.
 */
import { execFileSync } from "node:child_process";

const run = (fn, args = {}) => JSON.parse(execFileSync("npx", ["convex", "run", fn, JSON.stringify(args)], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }) || "null");
const warn = (what) => console.log(process.env.GITHUB_ACTIONS ? `::warning::${what}` : `warn ${what}`);

const incidentId = run("livecheck:start");
let a = null;
const began = Date.now();
try {
  while (!a && Date.now() - began < 150_000) {
    await new Promise((r) => setTimeout(r, 3000));
    a = run("livecheck:result", { incidentId });
  }
} finally {
  run("livecheck:finish", { incidentId });
}
if (!a) {
  console.log("FAIL no apology was written in 150 seconds");
  process.exit(1);
}
console.log(`ok   an apology was written in ${Math.round((Date.now() - began) / 1000)} s and removed again`);
if (a.basis === "session") console.log(`ok   it found the ${a.agent} session behind ${a.commit.slice(0, 7)}${a.addedTheLine ? ", the commit that added the line" : ""}`);
else warn(`No AI session was found: ${a.note}`);
if (a.writer === "template" && process.env.NO_MODEL) console.log("     No model here, so these are the plain words");
else if (a.writer === "template") warn("The words are the plain fallback, so the model didn't answer");
else console.log(`ok   ${a.writer} wrote it, with ${a.quotes} checked quotes and ${a.dropped} dropped`);
console.log(`     "${a.icing}"\n     "${a.body}"`);
