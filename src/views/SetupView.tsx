import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { ago, errorText } from "../lib/format";
import { CopyLine, Do, Problem, Secret, Sure, useNow, useToast } from "./bits";
import type { AppRow, Chats } from "./types";

export interface AppInput { name: string; repo: string; branch: string; sourceRoot: string; probationMinutes: number }
export interface SetupActions {
  save: (id: string | null, input: AppInput) => Promise<void>;
  secret: (id: string, kind: "sentry" | "entire", secret: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  test: (id: string, path: string) => Promise<{ ok: boolean; message: string }>;
  practice: (id: string, path: string) => Promise<void>;
  link: () => Promise<{ code: string }>;
  unlink: (id: string) => Promise<void>;
}

const PROBATION = [[60, "1 hour"], [360, "6 hours"], [1440, "24 hours"], [4320, "3 days"], [10_080, "7 days"]] as const;

export function SetupView({ apps, chats, act, account }: { apps: AppRow[]; chats: Chats; act: SetupActions; account?: ReactNode }) {
  const [adding, setAdding] = useState(false);
  const fresh = apps.length === 0;
  return (
    <div className="grid items-start gap-x-14 gap-y-14 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <section>
        <h1 className="shout text-[clamp(3rem,6vw,5rem)] uppercase">{fresh ? "What did your AI build?" : "Apps it answers for"}</h1>
        {fresh && <p className="mt-4 max-w-[46ch] text-[1.15rem]">Start with the repository. You'll see a practice apology from it before anything really breaks.</p>}
        <div className="mt-6 grid gap-5">
          {apps.map((a) => <AppCard key={a.id} app={a} act={act} hasChat={chats.chats.length > 0} />)}
          {fresh || adding ? (
            <div className={`label-card p-5 sm:p-6 ${adding ? "rise" : ""}`}>
              {!fresh && <h2 className="squeeze mb-4 text-[1.7rem]">Add an app</h2>}
              <AppForm act={act} onDone={() => setAdding(false)} onCancel={fresh ? undefined : () => setAdding(false)} />
            </div>
          ) : <button type="button" className="btn btn-ink justify-self-start" onClick={() => setAdding(true)}>Add an app</button>}
        </div>
      </section>
      <div className="grid gap-14 lg:pt-3">
        <ChatPanel chats={chats} act={act} />
        {account}
      </div>
    </div>
  );
}

/* One app, as three things that have to work. The first that doesn't is open. */

function AppCard({ app, act, hasChat }: { app: AppRow; act: SetupActions; hasChat: boolean }) {
  const now = useNow();
  const [editing, setEditing] = useState(false);
  const sentry = app.lastHookError ? "wrong" : app.hasSentrySecret && app.lastHookAt ? "done" : "todo";
  const next = !app.checked ? "find" : !app.practicedAt ? "practice" : sentry !== "done" ? "sentry" : null;
  const ready = Boolean(app.checked) && sentry === "done";
  return (
    <article className="label-card overflow-hidden" aria-label={app.name}>
      <div className="flex items-start justify-between gap-3 p-5 sm:px-6">
        <div className="min-w-0">
          <h2 className="squeeze text-[1.7rem] break-words">{app.name}</h2>
          <p className="break-all text-soft">{app.repo.replace(/^gh\//, "github.com/").replace(/^et\//, "Entire, ")}, {app.branch}</p>
          {ready && <p className="mt-1 font-semibold text-leaf">Watching. Last heard from Sentry {ago(app.lastHookAt!, now)}.</p>}
        </div>
        {!editing && <button type="button" className="btn btn-line shrink-0" onClick={() => setEditing(true)}>Edit<span className="sr-only"> {app.name}</span></button>}
      </div>
      {editing ? <div className="border-t border-rule p-5 sm:p-6"><AppForm app={app} act={act} onDone={() => setEditing(false)} onCancel={() => setEditing(false)} /></div> : (
        <>
          <Step n={1} title="Find the AI's session" state={app.checked ? "done" : "todo"} open={next === "find"}
            said={app.checked ? `${app.checked.file} was written with ${app.checked.agent}` : "Checks that it can read your history"}>
            <FindSession app={app} act={act} />
          </Step>
          <Step n={2} title="Rehearse" state={app.practicedAt ? "done" : "any"} open={next === "practice"} said={app.practicedAt ? `Last practice apology ${ago(app.practicedAt, now)}` : "Sends a practice apology. Nothing has to break"}>
            <Practice key={app.checked?.file ?? ""} app={app} act={act} hasChat={hasChat} />
          </Step>
          <Step n={3} title="Hear about crashes" state={sentry} open={next === "sentry"}
            said={app.lastHookError ?? (!app.hasSentrySecret ? "Connects Sentry" : app.lastHookAt ? `Sentry last called ${ago(app.lastHookAt, now)}` : "Secret saved. Waiting for Sentry's first call")}>
            <SentrySteps app={app} act={act} />
          </Step>
        </>
      )}
    </article>
  );
}

const MARK = { done: "bg-leaf text-white", todo: "bg-white text-ink inset-ring-2 inset-ring-ink", wrong: "bg-red text-white", any: "bg-white text-ink inset-ring-2 inset-ring-ink" };
const SAID = { done: "Done. ", todo: "To do. ", wrong: "Problem. ", any: "" };

function Step({ n, title, said, state, open, children }: { n: number; title: string; said: string; state: keyof typeof MARK; open: boolean; children: ReactNode }) {
  // Follows progress by itself until the person opens or closes it.
  const [mine, setMine] = useState<boolean | null>(null);
  const shown = mine ?? open;
  return (
    <details open={shown} className="border-t border-rule [&>summary::before]:content-none">
      <summary className="px-5 py-3.5 hover:bg-box-pale sm:px-6" onClick={(e) => { e.preventDefault(); setMine(!shown); }}>
        <span aria-hidden className={`squeeze mr-1.5 grid size-8 shrink-0 place-items-center rounded-full text-[1.05rem] ${MARK[state]}`}>{state === "done" ? "✓" : state === "wrong" ? "!" : n}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold"><span className="sr-only">{SAID[state]}</span>{title}</span>
          <span className={`block break-words text-[0.95rem] leading-snug ${state === "wrong" ? "font-semibold text-red" : "text-soft"}`}>{said}</span>
        </span>
        <span aria-hidden className={`text-[1.3rem] font-bold transition-transform ${shown ? "rotate-45" : ""}`}>+</span>
      </summary>
      <div className="px-5 pt-1 pb-6 sm:pr-6 sm:pl-[4.6rem]">{children}</div>
    </details>
  );
}

function useSend() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const send = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try { await work(); } catch (e) { setProblem(errorText(e)); } finally { setBusy(false); }
  };
  return { busy, problem, setProblem, send };
}

function PathField({ id, label, value, button, busy, busyWord, onGo, hint }: { id: string; label: string; value?: string; button: string; busy: boolean; busyWord: string; onGo: (path: string) => void; hint?: ReactNode }) {
  return (
    <form onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); onGo(String(new FormData(e.currentTarget).get("path") ?? "").trim()); }}>
      <label htmlFor={id} className="font-bold">{label}</label>
      <div className="mt-1.5 flex flex-wrap gap-2">
        <input id={id} name="path" required defaultValue={value} placeholder="src/checkout.ts" className="field min-w-[12rem] flex-1" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-describedby={hint ? `${id}-hint` : undefined} />
        <button className="btn btn-ink shrink-0" disabled={busy} aria-busy={busy}>{busy ? busyWord : button}</button>
      </div>
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-[0.95rem] text-soft">{hint}</p>}
    </form>
  );
}

function FindSession({ app, act }: { app: AppRow; act: SetupActions }) {
  const { busy, problem, send } = useSend();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const isEntire = app.repo.startsWith("et/");
  return (
    <div className="grid gap-5">
      <PathField id={`find-${app.id}`} label="A file your AI wrote" value={app.checked?.file} button="Look it up" busyWord="Looking" busy={busy}
        onGo={(path) => { setResult(null); void send(async () => { setResult(await act.test(app.id, path)); }); }}
        hint="The path as it is in the repository. Entire has to have been on when it was written." />
      <div role="status" className={result ? "" : "sr-only"}>{result && <p className={`rise font-semibold ${result.ok ? "text-leaf" : "text-red"}`}>{result.message}</p>}</div>
      {problem && <Problem>{problem}</Problem>}
      <details open={isEntire && !app.hasEntireSecret}>
        <summary className="font-bold">{app.hasEntireSecret ? "Entire service account is connected" : "Is the repository private, or on Entire?"}</summary>
        <SecretForm id={`es-${app.id}`} label="Entire service account secret" stored={app.hasEntireSecret} placeholder="ent_svc_"
          hint="A public GitHub repository doesn't need one. With one, it can also follow your fix through review." onSave={(s) => act.secret(app.id, "entire", s)} />
      </details>
    </div>
  );
}

function SecretForm({ id, label, stored, placeholder = "", hint, onSave }: { id: string; label: string; stored: boolean; placeholder?: string; hint?: string; onSave: (secret: string) => Promise<void> }) {
  const { busy, problem, send } = useSend();
  const toast = useToast();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    void send(async () => { await onSave(String(new FormData(form).get("secret") ?? "")); form.reset(); toast("Saved and encrypted"); });
  };
  return (
    <form onSubmit={submit} className="mt-2">
      <label htmlFor={id} className="font-bold">{label}</label>
      <div className="mt-1.5 flex flex-wrap gap-2">
        <div className="min-w-[12rem] flex-1"><Secret id={id} name="secret" required autoComplete="off" placeholder={stored ? "One is saved. Paste a new one to replace it" : placeholder} aria-describedby={`${id}-hint`} aria-invalid={problem ? true : undefined} /></div>
        <button className="btn btn-ink shrink-0" disabled={busy} aria-busy={busy}>{busy ? "Saving" : "Save"}</button>
      </div>
      <p id={`${id}-hint`} className="mt-1.5 text-[0.95rem] text-soft">{hint ? `${hint} ` : ""}Encrypted when saved and never shown again.</p>
      {problem && <div className="mt-3"><Problem>{problem}</Problem></div>}
    </form>
  );
}

function SentrySteps({ app, act }: { app: AppRow; act: SetupActions }) {
  return (
    <ol className="grid gap-6">
      <li>
        <p><strong>Make the integration.</strong> In Sentry, open Settings, Developer Settings and create an internal integration. Use this as its webhook URL:</p>
        <CopyLine text={app.webhookUrl} label="Webhook URL" />
        <p className="mt-1.5 text-[0.95rem] text-soft">Turn on Alert Rule Action. Give it read access to Issue & Event and tick the issue webhook.</p>
      </li>
      <li>
        <p><strong>Bring back its client secret.</strong> Sentry shows it once the integration is saved.</p>
        <SecretForm id={`ss-${app.id}`} label="Client secret" stored={app.hasSentrySecret} onSave={(s) => act.secret(app.id, "sentry", s)} />
      </li>
      <li>
        <p><strong>Tell Sentry when to call.</strong> In Alerts, create an issue alert for new issues, regressions and repeat events. For the action, send a notification through your integration. Its test button works too: this step turns green when Sentry calls.</p>
      </li>
    </ol>
  );
}

function Practice({ app, act, hasChat }: { app: AppRow; act: SetupActions; hasChat: boolean }) {
  const { busy, problem, send } = useSend();
  return (
    <div className="grid gap-4">
      <PathField id={`practice-${app.id}`} label="Apologise for this file" value={app.checked?.file} button="Send the practice apology" busyWord="Finding the session" busy={busy}
        onGo={(path) => void send(() => act.practice(app.id, path))}
        hint={`It reads the real session and writes a real apology, marked as practice. ${hasChat ? "It lands in your chat and here." : "It shows up here. Connect a chat to get it as a text."}`} />
      {problem && <Problem>{problem}</Problem>}
    </div>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return <div><label htmlFor={id} className="font-bold">{label}</label><div className="mt-1.5">{children}</div>{hint && <p id={`${id}-hint`} className="mt-1.5 text-[0.95rem] text-soft">{hint}</p>}</div>;
}

/** "github.com/you/night-ferry" becomes "Night ferry". */
export const nameFrom = (repo: string) => {
  const last = repo.trim().replace(/[?#].*$/, "").replace(/\.git$/, "").replace(/\/+$/, "").split("/").at(-1)?.replace(/[-_.]+/g, " ").trim() ?? "";
  return last.charAt(0).toUpperCase() + last.slice(1, 60);
};

function AppForm({ app, act, onDone, onCancel }: { app?: AppRow; act: SetupActions; onDone: () => void; onCancel?: (() => void) | undefined }) {
  const { busy, problem, setProblem, send } = useSend();
  const toast = useToast();
  const [name, setName] = useState<string | null>(app?.name ?? null);
  const [repo, setRepo] = useState(app?.repo.replace(/^gh\//, "") ?? "");
  const shown = name ?? nameFrom(repo);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "").trim();
    void send(async () => {
      await act.save(app?.id ?? null, { name: shown.trim() || nameFrom(repo) || "My app", repo: repo.trim(), branch: s("branch"), sourceRoot: s("sourceRoot"), probationMinutes: Number(s("probation")) });
      toast(app ? "Changes saved" : `${shown || "App"} added`);
      onDone();
    });
  };
  const k = app?.id ?? "new";
  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field id={`repo-${k}`} label="Repository" hint="Paste its GitHub address, or et/project/repo for one hosted on Entire.">
        <input id={`repo-${k}`} name="repo" required value={repo} onChange={(e) => { setRepo(e.target.value); setProblem(null); }} placeholder="github.com/you/your-app" className="field" inputMode="url" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-describedby={`repo-${k}-hint`} aria-invalid={problem ? true : undefined} />
      </Field>
      <Field id={`name-${k}`} label="What you call it"><input id={`name-${k}`} name="name" maxLength={60} value={shown} onChange={(e) => setName(e.target.value)} placeholder="Your app" className="field" autoComplete="off" /></Field>
      <details open={Boolean(app)} className="border-t border-rule pt-2">
        <summary className="font-bold">Branch, folder and probation</summary>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          <Field id={`branch-${k}`} label="Branch"><input id={`branch-${k}`} name="branch" defaultValue={app?.branch ?? "main"} className="field" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></Field>
          <Field id={`root-${k}`} label="Source folder" hint="Only if the app isn't at the top of the repository."><input id={`root-${k}`} name="sourceRoot" defaultValue={app?.sourceRoot} placeholder="apps/web" className="field" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></Field>
          <div className="sm:col-span-2">
            <Field id={`prob-${k}`} label="Probation after a fix" hint="How long Sentry has to stay quiet before it asks to be forgiven.">
              <select id={`prob-${k}`} name="probation" defaultValue={app?.probationMinutes ?? 1440} className="field">
                {PROBATION.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
                {app && !PROBATION.some(([m]) => m === app.probationMinutes) && <option value={app.probationMinutes}>{app.probationMinutes} minutes</option>}
              </select>
            </Field>
          </div>
        </div>
      </details>
      {problem && <Problem>{problem}</Problem>}
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-red" disabled={busy} aria-busy={busy}>{busy ? "Saving" : app ? "Save changes" : "Add the app"}</button>
        {onCancel && <button type="button" className="btn btn-quiet" onClick={onCancel}>Cancel</button>}
        {app && <div className="sm:ml-auto"><Sure ask={`Remove ${app.name} and every apology it made?`} yes="Remove" onYes={() => send(async () => { await act.remove(app.id); toast(`${app.name} removed`); })}>Remove this app</Sure></div>}
      </div>
    </form>
  );
}

const PLATFORM: Record<string, string> = { telegram: "Telegram", whatsapp: "WhatsApp", imessage: "iMessage", sms: "Text messages" };

function ChatPanel({ chats, act }: { chats: Chats; act: SetupActions }) {
  const now = useNow();
  const toast = useToast();
  const { problem, send } = useSend();
  const [code, setCode] = useState<string | null>(null);
  const count = chats.chats.length;
  const before = useRef(count);
  // The link happens in Telegram, so this page has to notice it.
  useEffect(() => {
    if (count > before.current) { setCode(null); toast("Chat connected"); }
    before.current = count;
  }, [count, toast]);
  return (
    <section>
      <h2 className="squeeze text-[2.2rem]">Where it says sorry</h2>
      {count > 0 && (
        <ul className="label-card mt-4 px-5">
          {chats.chats.map((c) => (
            <li key={c.id} className="border-t border-rule py-3 first:border-t-0">
              <strong>{PLATFORM[c.platform] ?? c.platform}</strong><span className="block text-[0.95rem] text-soft">You last wrote {ago(c.lastMessageAt, now)}</span>
              <Sure ask="Stop texting this chat?" yes="Unlink" onYes={() => send(async () => { await act.unlink(c.id); toast("Chat unlinked"); })}>Unlink</Sure>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 max-w-[42ch]">{count > 0 ? "Every app's apologies go to each linked chat." : "It texts you on Telegram. A bot can't write first, so you open the chat once."}</p>
      {!chats.bot ? <p className="mt-3 font-semibold">Texting isn't switched on here yet. Apologies still show up on this site.</p>
        : code ? (
          <div className="rise label-card mt-4 p-5">
            <a href={`https://t.me/${chats.bot}?start=${code}`} target="_blank" rel="noreferrer" className="btn btn-red w-full">Open Telegram and press Start</a>
            <p role="status" className="mt-3 font-semibold">This page will notice when you're in.</p>
            <details className="mt-1">
              <summary className="font-bold">Telegram is on another device</summary>
              <p className="mt-1 text-[0.95rem]">Send this to @{chats.bot}. It works once, for 15 minutes.</p>
              <CopyLine text={`/start ${code}`} label="Linking message" />
            </details>
          </div>
        ) : <Do work={() => send(async () => { setCode((await act.link()).code); })} className={`mt-4 ${count > 0 ? "btn-line" : "btn-red"}`} busy="Making a link">{count > 0 ? "Connect another chat" : "Connect Telegram"}</Do>}
      {problem && <div className="mt-4"><Problem>{problem}</Problem></div>}
    </section>
  );
}
