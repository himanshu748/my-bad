import type { ReactNode } from "react";
import { Cake } from "../cake/Cake";
import { Wordmark } from "../views/bits";

function Sorry({ icing, title, children }: { icing: string; title: string; children: ReactNode }) {
  return (
    <main id="main" className="mx-auto grid min-h-dvh max-w-[40rem] content-center gap-6 px-5 py-10">
      <div><Wordmark /></div>
      <Cake text={icing} width={900} />
      <div>
        <h1 className="squeeze text-[2rem]">{title}</h1>
        <div className="mt-2 text-[1.15rem]">{children}</div>
      </div>
    </main>
  );
}

export const NotFound = () => (
  <Sorry icing="Sorry, no such page" title="That address doesn't lead anywhere">
    <p>It may have been deleted or taken down, or the link got cut short.</p>
    <a href="/" className="btn btn-red mt-5">Go to the front page</a>
  </Sorry>
);

export const Broken = () => (
  <Sorry icing="My bad. This one's mine" title="This page crashed">
    <p>The crash has been reported. Loading it again usually helps.</p>
    <button type="button" onClick={() => location.reload()} className="btn btn-red mt-5">Load it again</button>
  </Sorry>
);

export const Stumble = ({ onRetry }: { onRetry: () => void }) => (
  <Sorry icing="My bad. This one's mine" title="This page crashed">
    <p>The crash has been reported and nothing you saved is lost.</p>
    <div className="mt-5 flex flex-wrap gap-3"><button type="button" onClick={onRetry} className="btn btn-red">Try again</button><a href="/incidents" className="btn btn-line">All apologies</a></div>
  </Sorry>
);

export const NoBackend = () => (
  <Sorry icing="Not plugged in yet" title="This copy has no backend">
    <p>Set <code>VITE_CONVEX_URL</code> and build again.</p>
  </Sorry>
);
