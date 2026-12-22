import type { ReactNode } from "react";
import { Nav, Tab } from "./bits";

export function Frame({ children, onSignOut }: { children: ReactNode; onSignOut?: () => void }) {
  return (
    <>
      <Nav>
        <Tab to="/incidents">Apologies</Tab>
        <Tab to="/setup">Setup</Tab>
        {onSignOut && <button type="button" onClick={onSignOut} className="rounded-[7px] px-3 py-2.5 hover:bg-white/60">Sign out</button>}
      </Nav>
      <main className="mx-auto max-w-[84rem] px-5 pt-6 pb-24 md:px-8 md:pt-10">{children}</main>
    </>
  );
}
