import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";

export type Shelf = FunctionReturnType<typeof api.incidents.list>;
export type IncidentData = NonNullable<FunctionReturnType<typeof api.incidents.get>>;
export type CrashDetail = Pick<IncidentData, "incident" | "apologies" | "events">;
export type Apology = CrashDetail["apologies"][number];
export type AppRow = FunctionReturnType<typeof api.apps.list>[number];
export type Chats = FunctionReturnType<typeof api.chats.list>;
export type Wall = NonNullable<FunctionReturnType<typeof api.wall.get>>;
export type Answer = "accept" | "reject" | "fixed" | "forgive" | "mute" | "unmute";
export type OnAnswer = (answer: Answer, extra?: { complaint?: string; fixNumber?: number }) => Promise<void>;
