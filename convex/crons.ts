import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("probation and fixes", { minutes: 1 }, internal.followup.tick, {});
crons.interval("clean up", { hours: 6 }, internal.maintenance.sweep, {});
export default crons;
