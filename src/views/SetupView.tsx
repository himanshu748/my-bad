import { type FormEvent, type ReactNode, useState } from "react";
import { ago, errorText } from "../lib/format";
import { Problem, useNow } from "./bits";
import type { AppRow, Chats } from "./types";

export interface AppInput { name: string; repo: string; branch: string; sourceRoot: string; probationMinutes: number; sentrySecret?: string; entireSecret?: string }
export interface SetupActions {
  save: (id: string | null, input: AppInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
  test: (id: string, path: string) => Promise<{ ok: boolean; message: string }>;
  link: () => Promise<{ code: string }>;
  unlink: (id: string) => Promise<void>;
}

const PROBATION = [[60, "1 hour"], [360, "6 hours"], [1440, "24 hours"], [4320, "3 days"], [10_080, "7 days"]] as const;

export function SetupView({ apps, chats, act }: { apps: AppRow[]; chats: Chats; act: SetupActions }) {
  const [adding, setAdding] = useState(apps.length === 0);
  return (
    <div className="grid gap-x-14 gap-y-14 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <section>
        <h1 className="shout text-[clamp(3rem,6vw,5rem)] uppercase">Apps it answers for</h1>
        <div className="mt-6 grid gap-5">
          {apps.map((a) => <AppCard key={a.id} app={a} act={act} />)}
          {adding ? (
            <div className="label-card p-5 sm:p-6">
              <h2 className="squeeze text-[1.7rem]">Add an app</h2>
              <AppForm act={act} onDone={() => setAdding(false)} onCancel={apps.length > 0 ? () => setAdding(false) : undefined} />
            </div>
          ) : <button type="button" className="btn btn-ink justify-self-start" onClick={() => setAdding(true)}>Add an app</button>}
        </div>
      </section>
      <ChatPanel chats={chats} act={act} />
    </div>
  );
}

function AppCard({ app, act }: { app: AppRow; act: SetupActions }) {
  const now = useNow();
  const [editing, setEditing] = useState(false);
  const [sure, setSure] = useState(false);
  const state = !app.hasSentrySecret ? "Needs the Sentry client secret" : app.lastHookError ? app.lastHookError : app.lastHookAt ? `Last heard from Sentry ${ago(app.lastHookAt, now)}` : "Waiting for the first webhook from Sentry";
  return (
    <article className="label-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="squeeze text-[1.7rem] break-words">{app.name}</h2>
          <p className="break-all text-soft">{app.repo.replace(/^gh\//, "github.com/").replace(/^et\//, "Entire, ")} on {app.branch}</p>
        </div>
        {!editing && <button type="button" className="btn btn-line" onClick={() => setEditing(true)}>Edit</button>}
      </div>
      <p className={`mt-3 font-semibold ${app.lastHookError || !app.hasSentrySecret ? "text-red" : app.lastHookAt ? "text-leaf" : ""}`}>{state}</p>
      {editing ? <AppForm app={app} act={act} onDone={() => setEditing(false)} onCancel={() => setEditing(false)} /> : (
        <>
          <SentrySteps url={app.webhookUrl} open={!app.lastHookAt} />
          <HistoryTest app={app} act={act} />
          <div className="mt-5">
            {sure
              ? <div className="flex flex-wrap items-center gap-3"><span className="font-semibold">Remove {app.name} and every apology it made?</span><button type="button" className="btn btn-red" onClick={() => void act.remove(app.id)}>Remove</button><button type="button" className="btn btn-quiet" onClick={() => setSure(false)}>Keep it</button></div>
              : <button type="button" className="btn btn-quiet" onClick={() => setSure(true)}>Remove this app</button>}
          </div>
        </>
      )}
    </article>
  );
}

function CopyLine({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2 flex items-stretch gap-2">
      <input readOnly value={text} aria-label={label} className="field min-w-0 flex-1 text-[0.95rem]" onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn btn-ink shrink-0" onClick={() => void navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); })}>{copied ? "Copied" : "Copy"}</button>
    </div>
  );
}

function SentrySteps({ url, open }: { url: string; open: boolean }) {
  return (
    <details open={open} className="mt-5 border-t border-rule pt-4">
      <summary className="cursor-pointer font-bold">Connect Sentry</summary>
      <ol className="mt-3 grid list-decimal gap-3 pl-5">
        <li>In Sentry, open Settings, Developer Settings and create an internal integration. Give it read access to issues and events.
          <CopyLine text={url} label="Webhook URL" />
          <span className="mt-1 block text-[0.92rem] text-soft">That's its Webhook URL. Switch on Alert Rule Action and tick the issue webhook.</span></li>
        <li>Copy the integration's client secret into this app with Edit.</li>
        <li>In Alerts, create an issue alert for new issues, regressions and repeat events. As the action, send a notification through your integration.</li>
      </ol>
    </details>
  );
}

function HistoryTest({ app, act }: { app: AppRow; act: SetupActions }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const run = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const path = String(new FormData(e.currentTarget).get("path") ?? "");
    setBusy(true);
    setResult(null);
    try { setResult(await act.test(app.id, path)); } catch (err) { setResult({ ok: false, message: errorText(err) }); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={run} className="mt-4 border-t border-rule pt-4">
      <label htmlFor={`path-${app.id}`} className="font-bold">Check that it can find a session</label>
      <div className="mt-2 flex gap-2">
        <input id={`path-${app.id}`} name="path" required placeholder="src/checkout.ts" className="field min-w-0 flex-1" autoComplete="off" autoCapitalize="none" spellCheck={false} />
        <button className="btn btn-line shrink-0" disabled={busy}>{busy ? "Looking" : "Look"}</button>
      </div>
      <p role="status" className={`mt-2 font-semibold ${result ? (result.ok ? "text-leaf" : "text-red") : "font-normal text-soft"}`}>{result?.message ?? "Type a file your AI wrote. This reads its real history."}</p>
    </form>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return <div><label htmlFor={id} className="font-bold">{label}</label><div className="mt-1.5">{children}</div>{hint && <p className="mt-1.5 text-[0.92rem] text-soft">{hint}</p>}</div>;
}

function AppForm({ app, act, onDone, onCancel }: { app?: AppRow; act: SetupActions; onDone: () => void; onCancel?: (() => void) | undefined }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true);
    setProblem(null);
    try {
      await act.save(app?.id ?? null, {
        name: s("name"), repo: s("repo"), branch: s("branch"), sourceRoot: s("sourceRoot"), probationMinutes: Number(s("probation")),
        // Blank means "leave what's stored alone".
        ...(s("sentrySecret") ? { sentrySecret: s("sentrySecret") } : {}), ...(s("entireSecret") ? { entireSecret: s("entireSecret") } : {}),
      });
      onDone();
    } catch (err) { setProblem(errorText(err)); setBusy(false); }
  };
  const k = app?.id ?? "new";
  return (
    <form onSubmit={submit} className="mt-4 grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`name-${k}`} label="Name"><input id={`name-${k}`} name="name" required maxLength={60} defaultValue={app?.name} placeholder="Crumb & Co" className="field" /></Field>
        <Field id={`repo-${k}`} label="Repository"><input id={`repo-${k}`} name="repo" required defaultValue={app?.repo.replace(/^gh\//, "")} placeholder="you/your-app" className="field" autoCapitalize="none" spellCheck={false} /></Field>
        <Field id={`branch-${k}`} label="Branch"><input id={`branch-${k}`} name="branch" defaultValue={app?.branch ?? "main"} className="field" autoCapitalize="none" spellCheck={false} /></Field>
        <Field id={`root-${k}`} label="Source folder" hint="Only if the app isn't at the top of the repo."><input id={`root-${k}`} name="sourceRoot" defaultValue={app?.sourceRoot} placeholder="apps/web" className="field" autoCapitalize="none" spellCheck={false} /></Field>
      </div>
      <Field id={`prob-${k}`} label="Probation after a fix" hint="How long Sentry has to stay quiet before it asks to be forgiven.">
        <select id={`prob-${k}`} name="probation" defaultValue={app?.probationMinutes ?? 1440} className="field">
          {PROBATION.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
          {app && !PROBATION.some(([m]) => m === app.probationMinutes) && <option value={app.probationMinutes}>{app.probationMinutes} minutes</option>}
        </select>
      </Field>
      <Field id={`ss-${k}`} label="Sentry client secret" hint={app?.hasSentrySecret ? "One is stored. Type a new one to replace it." : "From the internal integration. You can add it after saving, once you have the webhook URL."}>
        <input id={`ss-${k}`} name="sentrySecret" type="password" autoComplete="off" className="field" placeholder={app?.hasSentrySecret ? "Stored" : ""} />
      </Field>
      <Field id={`es-${k}`} label="Entire service account secret" hint={app?.hasEntireSecret ? "One is stored. Type a new one to replace it." : "Optional for a public GitHub repo. Needed for private repos, repos on Entire and following a fix through review."}>
        <input id={`es-${k}`} name="entireSecret" type="password" autoComplete="off" className="field" placeholder={app?.hasEntireSecret ? "Stored" : "ent_svc_"} />
      </Field>
      <p className="text-[0.92rem] text-soft">Secrets are encrypted before they're stored and never shown again, not even to you.</p>
      {problem && <Problem>{problem}</Problem>}
      <div className="flex flex-wrap gap-2.5">
        <button className="btn btn-red" disabled={busy}>{busy ? "Saving" : app ? "Save changes" : "Add the app"}</button>
        {onCancel && <button type="button" className="btn btn-quiet" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

const PLATFORM: Record<string, string> = { telegram: "Telegram", whatsapp: "WhatsApp", imessage: "iMessage", sms: "Text messages" };

function ChatPanel({ chats, act }: { chats: Chats; act: SetupActions }) {
  const now = useNow();
  const [code, setCode] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const link = async () => {
    setProblem(null);
    try { setCode((await act.link()).code); } catch (e) { setProblem(errorText(e)); }
  };
  const linked = chats.chats.length > 0;
  return (
    <section className="lg:pt-3">
      <h2 className="squeeze text-[2.2rem]">Where it says sorry</h2>
      {linked && (
        <ul className="label-card mt-4 px-5">
          {chats.chats.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-4 border-t border-rule py-3 first:border-t-0">
              <span><strong>{PLATFORM[c.platform] ?? c.platform}</strong><span className="block text-[0.92rem] text-soft">You last wrote {ago(c.lastMessageAt, now)}</span></span>
              <button type="button" className="btn btn-quiet" onClick={() => void act.unlink(c.id)}>Unlink</button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 max-w-[42ch]">{linked ? "Every app's apologies go to each linked chat." : "It texts you on Telegram. The bot can't write first, so you open the chat once."}</p>
      {!chats.bot ? <p className="mt-3 font-semibold">This deployment has no Telegram bot yet.</p>
        : code ? (
          <div className="rise label-card mt-4 p-5">
            <a href={`https://t.me/${chats.bot}?start=${code}`} target="_blank" rel="noreferrer" className="btn btn-red w-full">Open Telegram and press Start</a>
            <p className="mt-3 text-[0.95rem]">Works once, for 15 minutes. On another device, send the bot:</p>
            <CopyLine text={`/start ${code}`} label="Linking message" />
          </div>
        ) : <button type="button" className={`btn mt-4 ${linked ? "btn-line" : "btn-red"}`} onClick={() => void link()}>{linked ? "Connect another chat" : "Connect a chat"}</button>}
      {problem && <div className="mt-4"><Problem>{problem}</Problem></div>}
    </section>
  );
}
