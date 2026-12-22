import { cakePicture } from "../cake/picture";
import { slicesEaten } from "../../convex/lib/states";
import { CopyLine, Do, Problem, Sure, useToast, Working } from "./bits";
import type { IncidentData } from "./types";

interface Props { data: IncidentData; problem: string | null; onPublish: (on: boolean) => Promise<void>; onVideo: () => Promise<void>; onDelete: () => Promise<void> }

export function ShareView({ data, problem, onPublish, onVideo, onDelete }: Props) {
  const toast = useToast();
  const { slug, votesYes, votesNo, practice, gel, id } = data.incident;
  const icing = data.apologies[0]?.icing ?? "Sorry";
  const url = slug ? `${location.origin}/share/${slug}` : null;
  const save = async () => {
    await cakePicture({ text: icing, gel, seed: id, eaten: slicesEaten(data.incident, Date.now()) });
    toast("Cake saved to your downloads");
  };
  return (
    <section className="mt-10 grid gap-8">
      {!practice && (
        <div>
          <h2 className="squeeze text-[1.5rem]">Share the apology</h2>
          {url ? (
            <>
              <p className="mt-1">Public. {votesYes + votesNo === 0 ? "No votes yet." : `${votesYes} would forgive it, ${votesNo} wouldn't.`}</p>
              <CopyLine text={url} label="Public link" />
              <div className="mt-3 flex flex-wrap gap-2.5">
                {"share" in navigator && <button type="button" className="btn btn-red" onClick={() => void navigator.share({ title: icing, url }).catch(() => { /* closed the sheet */ })}>Share</button>}
                <a href={`/a/${slug}`} target="_blank" rel="noreferrer" className="btn btn-line">See the page</a>
                <Do work={async () => { await onPublish(false); toast("Taken down. The link is dead"); }} className="btn-quiet">Take it down</Do>
              </div>
            </>
          ) : (
            <>
              <p className="mt-1 max-w-[52ch]">Puts the cake, the words, the quotes, the file name and the error type on a page anyone with the link can open. The code and the Sentry link stay private.</p>
              <div className="mt-3 flex flex-wrap gap-2.5">
                <Do work={() => onPublish(true)} busy="Publishing">Make a public page</Do>
                <Do work={save} className="btn-quiet">Save the cake as a picture</Do>
              </div>
            </>
          )}
        </div>
      )}
      {(data.videoReady || data.video) && !practice && (
        <div>
          <h2 className="squeeze text-[1.5rem]">Say it to my face</h2>
          {data.video?.url ? <video src={data.video.url} controls playsInline className="mt-3 w-full max-w-[22rem] rounded-[12px]" />
            : data.video && data.video.status !== "failed" ? <div className="mt-2"><Working what={data.video.status === "voice" ? "Clearing its throat" : "Looking you in the eye"} /></div>
              : <><p className="mt-1">{data.video?.error ?? "A short talking video from Hedra. It costs about 40 cents."}</p><Do work={onVideo} className="btn-line mt-3">{data.video ? "Try again" : "Make the video"}</Do></>}
        </div>
      )}
      {problem && <Problem>{problem}</Problem>}
      <div><Sure ask={practice ? "Delete this practice run?" : "Delete this apology and its history for good?"} yes="Delete" onYes={onDelete}>{practice ? "Delete this practice run" : "Delete this apology"}</Sure></div>
    </section>
  );
}
