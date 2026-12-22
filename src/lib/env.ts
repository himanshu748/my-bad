import { ConvexReactClient } from "convex/react";
import { convexUrl } from "./visitor";

/** Missing in a design preview. Pages that need a backend say so. */
export const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

export { visitorId } from "./visitor";
