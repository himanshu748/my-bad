// Named, so the build can leave the rest of the SDK out.
import { browserTracingIntegration, captureException, ErrorBoundary, init, reactErrorHandler } from "@sentry/react";

const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;

export function startSentry() {
  if (!dsn) return;
  init({
    dsn,
    environment: import.meta.env.MODE,
    release: import.meta.env.VITE_RELEASE as string | undefined,
    integrations: [browserTracingIntegration()],
    tracesSampleRate: 0.2,
  });
}

export const sentryOn = Boolean(dsn);
export { captureException, ErrorBoundary, reactErrorHandler };
