/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type { ApiFromModules, FilterApi, FunctionReference } from "convex/server";
import type * as apps from "../apps.js";
import type * as auth from "../auth.js";
import type * as cake from "../cake.js";
import type * as chat from "../chat.js";
import type * as chats from "../chats.js";
import type * as crons from "../crons.js";
import type * as daily from "../daily.js";
import type * as demo from "../demo.js";
import type * as followup from "../followup.js";
import type * as game from "../game.js";
import type * as http from "../http.js";
import type * as incidents from "../incidents.js";
import type * as investigate from "../investigate.js";
import type * as lib_apology from "../lib/apology.js";
import type * as lib_crypto from "../lib/crypto.js";
import type * as lib_entire from "../lib/entire.js";
import type * as lib_evidence from "../lib/evidence.js";
import type * as lib_fromBase64 from "../lib/fromBase64.js";
import type * as lib_gemini from "../lib/gemini.js";
import type * as lib_github from "../lib/github.js";
import type * as lib_http from "../lib/http.js";
import type * as lib_paths from "../lib/paths.js";
import type * as lib_provenance from "../lib/provenance.js";
import type * as lib_quotes from "../lib/quotes.js";
import type * as lib_recording from "../lib/recording.js";
import type * as lib_redact from "../lib/redact.js";
import type * as lib_replies from "../lib/replies.js";
import type * as lib_report from "../lib/report.js";
import type * as lib_sentryPayload from "../lib/sentryPayload.js";
import type * as lib_states from "../lib/states.js";
import type * as lib_words from "../lib/words.js";
import type * as limits from "../limits.js";
import type * as livecheck from "../livecheck.js";
import type * as maintenance from "../maintenance.js";
import type * as model from "../model.js";
import type * as photon from "../photon.js";
import type * as proof from "../proof.js";
import type * as sentry from "../sentry.js";
import type * as users from "../users.js";
import type * as video from "../video.js";
import type * as wall from "../wall.js";

/**
 * A utility for referencing Convex functions in your app's API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
declare const fullApi: ApiFromModules<{
  "apps": typeof apps,
"auth": typeof auth,
"cake": typeof cake,
"chat": typeof chat,
"chats": typeof chats,
"crons": typeof crons,
"daily": typeof daily,
"demo": typeof demo,
"followup": typeof followup,
"game": typeof game,
"http": typeof http,
"incidents": typeof incidents,
"investigate": typeof investigate,
"lib/apology": typeof lib_apology,
"lib/crypto": typeof lib_crypto,
"lib/entire": typeof lib_entire,
"lib/evidence": typeof lib_evidence,
"lib/fromBase64": typeof lib_fromBase64,
"lib/gemini": typeof lib_gemini,
"lib/github": typeof lib_github,
"lib/http": typeof lib_http,
"lib/paths": typeof lib_paths,
"lib/provenance": typeof lib_provenance,
"lib/quotes": typeof lib_quotes,
"lib/recording": typeof lib_recording,
"lib/redact": typeof lib_redact,
"lib/replies": typeof lib_replies,
"lib/report": typeof lib_report,
"lib/sentryPayload": typeof lib_sentryPayload,
"lib/states": typeof lib_states,
"lib/words": typeof lib_words,
"limits": typeof limits,
"livecheck": typeof livecheck,
"maintenance": typeof maintenance,
"model": typeof model,
"photon": typeof photon,
"proof": typeof proof,
"sentry": typeof sentry,
"users": typeof users,
"video": typeof video,
"wall": typeof wall,
}>;
export declare const api: FilterApi<typeof fullApi, FunctionReference<any, "public">>;
export declare const internal: FilterApi<typeof fullApi, FunctionReference<any, "internal">>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authUsername: import("@convex-dev/auth/components/username/_generated/component.js").ComponentApi<"authUsername">;
  photon: import("@photon-ai/convex/_generated/component.js").ComponentApi<"photon">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  investigations: import("@convex-dev/workpool/_generated/component.js").ComponentApi<"investigations">;
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
};
