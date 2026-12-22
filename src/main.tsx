import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import "./styles.css";
import { Landing } from "./pages/Landing";
import { Sentry, startSentry } from "./lib/sentry";
import { Broken, NotFound } from "./pages/Oops";

startSentry();
const Live = lazy(() => import("./Live"));
const Preview = import.meta.env.DEV ? lazy(() => import("./preview/Preview")) : null;

createRoot(document.getElementById("root")!, {
  onUncaughtError: Sentry.reactErrorHandler(),
  onRecoverableError: Sentry.reactErrorHandler(),
}).render(
  <StrictMode>
    <Sentry.ErrorBoundary fallback={<Broken />}>
      <BrowserRouter>
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Landing />} />
            {Preview && <Route path="/preview/*" element={<Preview />} />}
            {["/demo", "/signin", "/incidents", "/incidents/:id", "/setup", "/a/:slug"].map((p) => <Route key={p} path={p} element={<Live />} />)}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </Sentry.ErrorBoundary>
  </StrictMode>,
);
