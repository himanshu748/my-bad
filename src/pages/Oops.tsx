import type { ReactNode } from "react";
import { Cake } from "../cake/Cake";
import { Wordmark } from "../views/bits";

function Sorry({ icing, children }: { icing: string; children: ReactNode }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-[40rem] content-center gap-6 px-5 py-10">
      <div><Wordmark /></div>
      <Cake text={icing} width={900} />
      {children}
    </main>
  );
}

export const NotFound = () => (
  <Sorry icing="Sorry, no such page">
    <p className="text-[1.15rem]">That address doesn't lead anywhere. <a href="/" className="font-bold underline underline-offset-4">Go to the front page</a></p>
  </Sorry>
);

export const Broken = () => (
  <Sorry icing="My bad. This one's mine">
    <p className="text-[1.15rem]">The page crashed and the crash has been reported. <button type="button" onClick={() => location.reload()} className="font-bold underline underline-offset-4">Reload it</button></p>
  </Sorry>
);

export const NoBackend = () => (
  <Sorry icing="Not plugged in yet">
    <p className="text-[1.15rem]">This copy of My Bad has no backend address. Set <code>VITE_CONVEX_URL</code> and build again.</p>
  </Sorry>
);
