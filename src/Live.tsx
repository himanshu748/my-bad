import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { useConvexAuth, useConvexConnectionState } from "convex/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigationType, useParams } from "react-router";
import { api } from "../convex/_generated/api";
import { convex } from "./lib/env";
import { ErrorBoundary } from "./lib/sentry";
import { DemoPage } from "./pages/DemoPage";
import { IncidentPage } from "./pages/IncidentPage";
import { NoBackend, NotFound, Stumble } from "./pages/Oops";
import { PublicPage } from "./pages/PublicPage";
import { SetupPage } from "./pages/SetupPage";
import { ShelfPage } from "./pages/ShelfPage";
import { SignIn } from "./pages/SignIn";
import { ToastHost } from "./views/bits";
import { Frame, Loading } from "./views/Frame";

const authApi = { refreshSession: api.auth.refreshSession, signOut: api.auth.signOut, isAuthenticated: api.auth.isAuthenticated };

export default function Live() {
  const { pathname } = useLocation();
  if (!convex) return <NoBackend />;
  return (
    <ConvexAuthProvider client={convex} api={authApi}>
      <ToastHost>
        <Offline />
        {/* One page falling over shouldn't take the others with it. */}
        <ErrorBoundary key={pathname} fallback={({ resetError }) => <Stumble onRetry={resetError} />}><Pages /></ErrorBoundary>
        <Arrive />
      </ToastHost>
    </ConvexAuthProvider>
  );
}

function Pages() {
  const { pathname } = useLocation();
  const { id, slug } = useParams();
  if (pathname === "/demo") return <DemoPage />;
  if (slug) return <PublicPage slug={slug} />;
  if (pathname === "/signin") return <SignIn />;
  if (id) return <Private shape="cake"><IncidentPage id={id} /></Private>;
  if (pathname === "/incidents") return <Private shape="cake"><ShelfPage /></Private>;
  if (pathname === "/setup") return <Private shape="cards"><SetupPage /></Private>;
  return <NotFound />;
}

function Private({ children, shape }: { children: ReactNode; shape: "cake" | "cards" }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { pathname } = useLocation();
  if (isLoading) return <Frame><Loading what="Opening the box" shape={shape} /></Frame>;
  if (!isAuthenticated) return <Navigate to={`/signin?next=${encodeURIComponent(pathname)}`} replace />;
  return children;
}

/** Says so when what's on screen may be old. A blink isn't worth a word. */
function Offline() {
  const { isWebSocketConnected, hasEverConnected } = useConvexConnectionState();
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (isWebSocketConnected) return;
    const id = setTimeout(() => setLate(true), hasEverConnected ? 3500 : 8000);
    return () => { clearTimeout(id); setLate(false); };
  }, [isWebSocketConnected, hasEverConnected]);
  return (
    <div role="status" className="sticky top-0 z-30">
      {late && !isWebSocketConnected && <p className="bg-ink px-5 py-2.5 text-center font-semibold text-white">{hasEverConnected ? "Connection lost. This page may be out of date. Reconnecting" : "Can't reach the server yet. Still trying"}</p>}
    </div>
  );
}

function Arrive() {
  const { pathname } = useLocation();
  const how = useNavigationType();
  const first = useRef(true);
  useEffect(() => {
    // The browser restores the place on Back. A new page starts at its top,
    // and the keyboard and screen reader start there too.
    if (!first.current && how !== "POP") {
      scrollTo({ top: 0, behavior: "instant" });
      document.getElementById("main")?.focus({ preventScroll: true });
    }
    first.current = false;
  }, [pathname, how]);
  return null;
}
