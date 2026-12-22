import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import "./styles.css";
import { All, Game } from "./pages/Game";
import { ErrorBoundary, reactErrorHandler, startSentry } from "./lib/sentry";
import { Broken, NotFound } from "./pages/Oops";
import { Working } from "./views/bits";

startSentry();
const Makers = lazy(() => import("./pages/Makers").then((m) => ({ default: m.Makers })));
const Live = lazy(() => import("./Live"));
const Preview = import.meta.env.DEV ? lazy(() => import("./preview/Preview")) : null;

const Opening = () => <main id="main" className="grid min-h-dvh place-items-center"><Working what="Opening the box" /></main>;

createRoot(document.getElementById("root")!, {
  onUncaughtError: reactErrorHandler(),
  onRecoverableError: reactErrorHandler(),
}).render(
  <StrictMode>
    <ErrorBoundary fallback={<Broken />}>
      <BrowserRouter>
        <Suspense fallback={<Opening />}>
          <Routes>
            <Route path="/" element={<Game />} />
            <Route path="/m/:id" element={<Game />} />
            <Route path="/all" element={<All />} />
            <Route path="/makers" element={<Makers />} />
            {Preview && <Route path="/preview/*" element={<Preview />} />}
            {["/demo", "/signin", "/incidents", "/incidents/:id", "/setup", "/a/:slug"].map((p) => <Route key={p} path={p} element={<Live />} />)}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);
