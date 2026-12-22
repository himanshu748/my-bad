import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { useConvexAuth } from "convex/react";
import { type ReactNode, useEffect } from "react";
import { Navigate, useLocation, useParams } from "react-router";
import { api } from "../convex/_generated/api";
import { convex } from "./lib/env";
import { DemoPage } from "./pages/DemoPage";
import { IncidentPage } from "./pages/IncidentPage";
import { NoBackend, NotFound } from "./pages/Oops";
import { PublicPage } from "./pages/PublicPage";
import { SetupPage } from "./pages/SetupPage";
import { ShelfPage } from "./pages/ShelfPage";
import { SignIn } from "./pages/SignIn";
import { Working } from "./views/bits";

const authApi = { refreshSession: api.auth.refreshSession, signOut: api.auth.signOut, isAuthenticated: api.auth.isAuthenticated };

export default function Live() {
  if (!convex) return <NoBackend />;
  return <ConvexAuthProvider client={convex} api={authApi}><Pages /></ConvexAuthProvider>;
}

function Pages() {
  const { pathname } = useLocation();
  const { id, slug } = useParams();
  useEffect(() => { scrollTo(0, 0); }, [pathname]);
  if (pathname === "/demo") return <DemoPage />;
  if (slug) return <PublicPage slug={slug} />;
  if (pathname === "/signin") return <SignIn />;
  if (id) return <Private><IncidentPage id={id} /></Private>;
  if (pathname === "/incidents") return <Private><ShelfPage /></Private>;
  if (pathname === "/setup") return <Private><SetupPage /></Private>;
  return <NotFound />;
}

function Private({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { pathname } = useLocation();
  if (isLoading) return <main className="grid min-h-dvh place-items-center"><Working what="Opening the box" /></main>;
  if (!isAuthenticated) return <Navigate to={`/signin?next=${encodeURIComponent(pathname)}`} replace />;
  return children;
}

