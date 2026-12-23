/**
 * Asks Photon whether it takes our key, before anything is deployed with it.
 * A refused key otherwise shows up only as a bot that never answers: messages
 * still come in, because those are checked with the webhook's own secret.
 *
 *   node scripts/photoncheck.mjs          (uses PHOTON_PROJECT_ID and PHOTON_API_KEY)
 *
 * It only counts the project's chats. It sends nothing and never prints the key.
 */
import { ApiError } from "@photon-ai/api";
import { Photon } from "@photon-ai/api/2026-07-01";

const { PHOTON_PROJECT_ID: id, PHOTON_API_KEY: key, PHOTON_BASE_URL: baseUrl } = process.env;
const say = (level, what) => console.log(process.env.GITHUB_ACTIONS ? `::${level}::${what}` : `${level} ${what}`);

if (!id || !key) console.log("Photon isn't set up, so chat stays off");
else {
  try {
    const photon = new Photon({ ...(baseUrl ? { baseUrl } : {}), headers: { Authorization: `Bearer ${key}` } });
    await photon.projects.countSpaces({ path: { id } });
    console.log("ok   Photon takes the key");
  } catch (error) {
    const status = error instanceof ApiError ? error.status : undefined;
    if (status === 401) {
      say("error", `Photon refuses PHOTON_API_KEY, so the bot could read messages but never answer.${key.startsWith("pho_sk_") ? "" : " A project key starts with pho_sk_ and this one doesn't."} Create a key in the project and save it as PHOTON_API_KEY`);
      process.exitCode = 1;
    } else if (status === 403 || status === 404) {
      say("error", `Photon takes the key but not for this project (${status}). Check that PHOTON_PROJECT_ID and PHOTON_API_KEY come from the same project, and that the key may write`);
      process.exitCode = 1;
    } else {
      // Photon being down is no reason to hold back a deploy.
      say("warning", `Photon couldn't be asked about the key${status ? ` (${status})` : ""}`);
    }
  }
}
