import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("probation and fixes", { minutes: 1 }, internal.followup.tick, {});
crons.interval("clean up", { hours: 6 }, internal.maintenance.sweep, {});
crons.interval("open the recordings", { hours: 24 }, internal.proof.checkAll, {});
crons.interval("one mistake a day", { minutes: 15 }, internal.daily.send, {});
export default crons;
