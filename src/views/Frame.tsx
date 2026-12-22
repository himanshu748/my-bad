import type { ReactNode } from "react";
import { Bone, Nav, Tab, Working } from "./bits";

export function Frame({ children }: { children: ReactNode }) {
  return (
    <>
      <Nav>
        <Tab to="/incidents">Apologies</Tab>
        <Tab to="/setup">Setup</Tab>
      </Nav>
      <main id="main" tabIndex={-1} className="mx-auto max-w-[84rem] px-5 pt-6 pb-28 outline-none md:px-8 md:pt-10">{children}</main>
    </>
  );
}

/** A cake and some words, or a list of cards, before the real ones arrive. */
export function Loading({ what, shape }: { what: string; shape: "cake" | "cards" }) {
  return (
    <div aria-busy>
      <div className="sr-only"><Working what={what} /></div>
      {shape === "cake" ? (
        <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <Bone className="aspect-[4/3] rounded-[4%]" />
          <div className="grid gap-4 lg:pt-10"><Bone className="h-14 w-4/5" /><Bone className="h-14 w-3/5" /><Bone className="h-6 w-full" /><Bone className="h-12 w-36" /></div>
        </div>
      ) : (
        <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="grid gap-5"><Bone className="h-16 w-3/4" /><Bone className="h-72" /></div><Bone className="h-56 lg:mt-20" />
        </div>
      )}
    </div>
  );
}
