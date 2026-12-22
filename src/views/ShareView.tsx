import { useState } from "react";
import { Problem, Working } from "./bits";
import type { IncidentData } from "./types";

export function ShareView({ data, problem, onPublish, onVideo, onDelete }: { data: IncidentData; problem: string | null; onPublish: (on: boolean) => void; onVideo: () => void; onDelete: () => void }) {
  const [copied, setCopied] = useState(false);
  const [sure, setSure] = useState(false);
  const { slug, votesYes, votesNo } = data.incident;
  const url = slug ? `${location.origin}/share/${slug}` : null;
  return (
    <section className="mt-10 grid gap-5">
      <div>
        <h2 className="squeeze text-[1.5rem]">Share the apology</h2>
        {url ? (
          <>
            <p className="mt-1">Public. {votesYes + votesNo === 0 ? "No votes yet." : `${votesYes} would forgive it, ${votesNo} wouldn't.`}</p>
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button type="button" className="btn btn-ink" onClick={() => void navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}>{copied ? "Copied" : "Copy the link"}</button>
              <button type="button" className="btn btn-line" onClick={() => onPublish(false)}>Take it down</button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-1 max-w-[52ch]">Puts the cake, the words, the quotes, the file name and the error type on a page anyone with the link can open. The code and the Sentry link stay private.</p>
            <button type="button" className="btn btn-line mt-3" onClick={() => onPublish(true)}>Make a public page</button>
          </>
        )}
      </div>
      {(data.videoReady || data.video) && (
        <div>
          <h2 className="squeeze text-[1.5rem]">Say it to my face</h2>
          {data.video?.url ? <video src={data.video.url} controls playsInline className="mt-3 w-full max-w-[22rem] rounded-[12px]" />
            : data.video && data.video.status !== "failed" ? <div className="mt-2"><Working what={data.video.status === "voice" ? "Clearing its throat" : "Looking you in the eye"} /></div>
              : <><p className="mt-1">{data.video?.error ?? "A short talking video from Hedra. It costs about 40 cents."}</p><button type="button" className="btn btn-line mt-3" onClick={onVideo}>{data.video ? "Try again" : "Make the video"}</button></>}
        </div>
      )}
      {problem && <Problem>{problem}</Problem>}
      <div>
        {sure
          ? <div className="flex flex-wrap items-center gap-3"><span className="font-semibold">Delete this apology and its history for good?</span><button type="button" className="btn btn-red" onClick={onDelete}>Delete</button><button type="button" className="btn btn-quiet" onClick={() => setSure(false)}>Keep it</button></div>
          : <button type="button" className="btn btn-quiet" onClick={() => setSure(true)}>Delete this apology</button>}
      </div>
    </section>
  );
}
