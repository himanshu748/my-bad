import { registerStaticRoutes } from "@convex-dev/static-hosting";
import { httpRouter } from "convex/server";
import { components } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { share as shareMistake } from "./game";
import { photon, photonReady } from "./photon";
import { receive } from "./sentry";
import { cake, share } from "./wall";

const http = httpRouter();

http.route({ pathPrefix: "/hooks/sentry/", method: "POST", handler: receive });
photon.registerRoutes(http);
http.route({ pathPrefix: "/share/", method: "GET", handler: share });
http.route({ pathPrefix: "/s/", method: "GET", handler: shareMistake });
http.route({ pathPrefix: "/cake/", method: "GET", handler: cake });

/** Which parts are switched on. Says yes or no, never a value. */
http.route({
  path: "/health",
  method: "GET",
  handler: httpAction(async () =>
    Response.json({
      ok: true,
      chat: photonReady() && Boolean(process.env.PHOTON_WEBHOOK_SECRET),
      secrets: (process.env.MYBAD_ENCRYPTION_KEY ?? "").length >= 32,
      model: Boolean(process.env.GEMINI_API_KEY),
      reporting: Boolean(process.env.SENTRY_DSN),
      video: Boolean(process.env.HEDRA_API_KEY),
    }, { headers: { "Cache-Control": "no-store" } })),
});

// The site itself answers everything else, so this stays last.
registerStaticRoutes(http, components.staticHosting);

export default http;
