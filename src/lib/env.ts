import { ConvexReactClient } from "convex/react";

const url = import.meta.env.VITE_CONVEX_URL as string | undefined;
/** Missing in a design preview. Pages that need a backend say so. */
export const convex = url ? new ConvexReactClient(url) : null;

export function visitorId(): string {
  const key = "mybad.visitor";
  try {
    const old = localStorage.getItem(key);
    if (old && /^[a-z0-9]{24}$/.test(old)) return old;
  } catch { /* private mode: a fresh id each visit is fine */ }
  const id = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => "abcdefghijklmnopqrstuvwxyz012345"[b % 32]).join("");
  try { localStorage.setItem(key, id); } catch { /* same */ }
  return id;
}
