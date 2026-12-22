/**
 * Sends one signed crash through a running backend and waits for the apology.
 * Nothing is mocked: it reads a real public Entire session from GitHub.
 *
 *   BASE=http://127.0.0.1:3211 DEMO_SENTRY_CLIENT_SECRET=... node scripts/smoke.mjs
 *
 * The crash is made up. The commit, the line and the AI session behind it are
 * real, from the public repository of Entire's own CLI. Run it only against a
 * throwaway backend, because it points the demo app at that repository.
 */
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";

const base = process.env.BASE ?? "http://127.0.0.1:3211";
const secret = process.env.DEMO_SENTRY_CLIENT_SECRET;
if (!secret) throw new Error("Set DEMO_SENTRY_CLIENT_SECRET to the value the backend has");

const COMMIT = "7a15f32532e0ec32661fdcf0650c1cc40dec8c20";
const LINE = "\treturn !t.explicitlySelected && unpinned > 1";
const visitorId = randomBytes(12).toString("hex");

const run = (fn, args = {}) => JSON.parse(execFileSync("npx", ["convex", "run", fn, JSON.stringify(args)], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }) || "null");
const check = (what, ok, saw) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `, got ${JSON.stringify(saw)}`}`);
  if (!ok) process.exit(1);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (let i = 0; ; i++) {
  const up = await fetch(`${base}/health`).then((r) => r.json()).catch(() => null);
  if (up?.ok) { check("backend is up and can store secrets", up.secrets === true, up); break; }
  if (i > 90) check("backend is up", false, up);
  await sleep(2000);
}

const hook = new URL(/https?:\/\/\S+/.exec(run("demo:setup"))[0]).pathname;
const body = JSON.stringify({
  action: "triggered",
  data: { event: {
    issue_id: `smoke-${Date.now()}`, title: "panic: smoke test", release: COMMIT, environment: "smoke", tags: [["mybad.visitor", visitorId]],
    exception: { values: [{ type: "SmokeTest", value: "a made-up crash on a real line", stacktrace: { frames: [
      { filename: "cmd/entire/cli/remote_topology.go", function: "ambiguous", lineno: 142, in_app: true, context_line: LINE },
    ] } }] },
  } },
});
const id = randomUUID();
const send = (path, key) => fetch(base + path, {
  method: "POST", body,
  headers: { "Content-Type": "application/json", "Sentry-Hook-Resource": "event_alert", "Request-ID": id, "Sentry-Hook-Signature": createHmac("sha256", key).update(body).digest("hex") },
});

check("an unknown hook is refused", (await send("/hooks/sentry/nobody-has-this-hook-key", secret)).status === 404);
check("a wrong signature is refused", (await send(hook, "not the secret")).status === 401);
const first = await send(hook, secret);
const said = await first.text();
check("a signed crash is accepted", first.status === 200 && said === "ok", `${first.status} ${said}`);
check("the same delivery counts once", (await (await send(hook, secret)).text()) === "duplicate");
const forged = await fetch(`${base}/photon/webhook`, { method: "POST", body: "{}", headers: { "Content-Type": "application/json" } });
check("an unsigned chat message is refused", forged.status >= 400 && forged.status < 500, forged.status);

let crash;
for (let i = 0; i < 60 && !crash?.apologies.length; i++) {
  await sleep(3000);
  crash = run("demo:watch", { visitorId })?.crash;
}
const apology = crash?.apologies[0];
check("an apology was written", Boolean(apology), crash?.incident);
check("it found the commit that added the line", apology.commit?.sha === COMMIT && apology.commit.addedTheLine, apology);
check("it found the AI session behind that commit", apology.basis === "session" && Boolean(apology.session?.agent), apology);
console.log(`     ${apology.session.agent}, checkpoint ${apology.session.checkpointId}\n     "${apology.body}"`);

run("demo:answer", { visitorId, answer: "accept" });
run("demo:answer", { visitorId, answer: "fixed" });
const after = run("demo:watch", { visitorId }).crash.incident.status;
check("accepting and fixing starts probation", after === "probation", after);
