import { type FormEvent, useState } from "react";
import { Do, Problem, Secret, useToast } from "./bits";

export interface AccountActions {
  signOut: () => Promise<unknown> | void;
  /** Resolves to a sentence for people when it's refused. */
  changePassword: (current: string, next: string) => Promise<string | null>;
  deleteAccount: (password: string) => Promise<string | null>;
}

export function AccountView({ username, act }: { username: string | null; act: AccountActions }) {
  const [open, setOpen] = useState<"password" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const toast = useToast();
  const toggle = (what: typeof open) => { setProblem(null); setOpen(open === what ? null : what); };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setProblem(null);
    try {
      const refused = open === "password" ? await act.changePassword(String(f.get("current")), String(f.get("next"))) : await act.deleteAccount(String(f.get("current")));
      if (refused) setProblem(refused);
      else if (open === "password") { toast("Password changed. Other devices are signed out"); setOpen(null); }
    } catch {
      setProblem("The server didn't answer. Check your connection and try again.");
    } finally { setBusy(false); }
  };
  return (
    <section>
      <h2 className="squeeze text-[2.2rem]">Your account</h2>
      <p className="mt-2">Signed in{username ? <> as <strong>{username}</strong></> : ""}.</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Do work={act.signOut} busy="Signing out">Sign out</Do>
        <button type="button" className="btn btn-quiet" aria-expanded={open === "password"} onClick={() => toggle("password")}>Change password</button>
        <button type="button" className="btn btn-quiet" aria-expanded={open === "delete"} onClick={() => toggle("delete")}>Delete account</button>
      </div>
      {open && (
        <form key={open} onSubmit={(e) => void submit(e)} className="rise label-card mt-4 grid gap-4 p-5">
          {open === "delete" && <p>This deletes your apps, apologies, chats and stored secrets for good. There's no way back.</p>}
          <input type="text" name="username" autoComplete="username" value={username ?? ""} readOnly hidden />
          <div><label htmlFor="current" className="font-bold">{open === "delete" ? "Your password, to be sure" : "Current password"}</label><div className="mt-1.5"><Secret id="current" name="current" required autoFocus autoComplete="current-password" /></div></div>
          {open === "password" && <div><label htmlFor="next" className="font-bold">New password</label><div className="mt-1.5"><Secret id="next" name="next" required minLength={8} autoComplete="new-password" aria-describedby="next-hint" /></div><p id="next-hint" className="mt-1.5 text-[0.95rem] text-soft">At least 8 characters.</p></div>}
          {problem && <Problem>{problem}</Problem>}
          <div className="flex flex-wrap gap-3">
            <button className={`btn ${open === "delete" ? "btn-red" : "btn-ink"}`} disabled={busy} aria-busy={busy}>{open === "delete" ? (busy ? "Deleting" : "Delete everything") : busy ? "Changing" : "Change password"}</button>
            <button type="button" className="btn btn-quiet" onClick={() => toggle(open)}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  );
}
