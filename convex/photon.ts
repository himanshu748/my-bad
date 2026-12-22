import { PhotonComponent } from "@photon-ai/convex";
import { components, internal } from "./_generated/api";
import type { ActionCtx, MutationCtx } from "./_generated/server";

export const photon: PhotonComponent = new PhotonComponent(components.photon, {
  onTurn: internal.chat.respond,
  // Every text gets its own answer. Nothing here is slow enough to collapse.
  mode: "immediate",
});

export const photonReady = () => Boolean(process.env.PHOTON_API_KEY && process.env.PHOTON_PROJECT_ID);

export async function say(ctx: MutationCtx | ActionCtx, spaceId: string, text: string, turnId?: string): Promise<void> {
  if (!photonReady()) {
    console.warn("Photon isn't set up, so nothing was sent");
    return;
  }
  await photon.sendMessage(ctx, {
    spaceId,
    content: { type: "text", format: "plain", text },
    ...(turnId ? { turnId } : {}),
  });
}
