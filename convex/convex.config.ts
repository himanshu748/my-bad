import auth from "@convex-dev/auth/convex.config.js";
import authPassword from "@convex-dev/auth/components/password/convex.config.js";
import authUsername from "@convex-dev/auth/components/username/convex.config.js";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import staticHosting from "@convex-dev/static-hosting/convex.config.js";
import workpool from "@convex-dev/workpool/convex.config.js";
import photon from "@photon-ai/convex/convex.config";
import { defineApp } from "convex/server";

const app = defineApp();
app.use(auth);
app.use(authPassword);
app.use(authUsername);
app.use(photon);
app.use(rateLimiter);
app.use(workpool, { name: "investigations" });
app.use(staticHosting);

export default app;
