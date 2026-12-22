import { useSignInWithUsernamePassword, useSignUpWithUsernamePassword } from "@convex-dev/auth/methods/username-password/react";
import { useConvexAuth } from "convex/react";
import { type FormEvent, useState } from "react";
import { Navigate, useSearchParams } from "react-router";
import { api } from "../../convex/_generated/api";
import { aboutUsername, authWords } from "../lib/authWords";
import { Problem, Secret, useTitle, Wordmark } from "../views/bits";

export function SignIn() {
  const [params, setParams] = useSearchParams();
  const isNew = params.has("new");
  useTitle(isNew ? "Create an account | My Bad" : "Sign in | My Bad");
  const { isAuthenticated } = useConvexAuth();
  const { signIn, pending: signingIn } = useSignInWithUsernamePassword(api.auth);
  const { signUp, pending: signingUp } = useSignUpWithUsernamePassword(api.auth);
  const [problem, setProblem] = useState<{ text: string; field: "username" | "password" } | null>(null);
  const pending = signingIn || signingUp;

  const next = params.get("next");
  // Only our own pages: an address from outside must not steer the redirect.
  if (isAuthenticated) return <Navigate to={next && /^\/(incidents|setup)(\/[\w]+)?$/.test(next) ? next : isNew ? "/setup" : "/incidents"} replace />;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const typed = new FormData(form);
    const input = { username: String(typed.get("username")), password: String(typed.get("password")) };
    setProblem(null);
    try {
      const result = isNew ? await signUp(input) : await signIn(input);
      if (result.status === "error") {
        const { error } = result.userError;
        const field = aboutUsername(error) ? "username" : "password";
        setProblem({ text: authWords(error), field });
        form.querySelector<HTMLInputElement>(`#${field}`)?.focus();
      }
    } catch {
      setProblem({ text: "The server didn't answer. Check your connection and try again.", field: "password" });
    }
  };
  const wrong = (field: string) => (problem?.field === field ? { "aria-invalid": true, "aria-errormessage": "problem" } as const : {});

  return (
    <main id="main" className="mx-auto grid min-h-dvh max-w-[27rem] content-center gap-6 px-5 py-10">
      <div><Wordmark /></div>
      <div>
        <h1 className="shout text-[4rem] uppercase">{isNew ? "Get a box" : "Welcome back"}</h1>
        <p className="mt-3 text-[1.1rem]">{isNew ? "Two fields, then you're on to your repository." : "Your apologies are where you left them."}</p>
      </div>
      <form key={String(isNew)} onSubmit={(e) => void submit(e)} className="label-card grid gap-4 p-5 sm:p-6">
        <div>
          <label htmlFor="username" className="font-bold">Username</label>
          <input id="username" name="username" required autoFocus autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="field mt-1.5" {...wrong("username")} />
        </div>
        <div>
          <label htmlFor="password" className="font-bold">Password</label>
          <div className="mt-1.5"><Secret id="password" name="password" required {...(isNew ? { minLength: 8, "aria-describedby": "password-hint" } : {})} autoComplete={isNew ? "new-password" : "current-password"} {...wrong("password")} /></div>
          {isNew && <p id="password-hint" className="mt-1.5 text-[0.95rem] text-soft">At least 8 characters. Let your password manager save it: there's no email on file, so a lost one can't be reset.</p>}
        </div>
        {problem && <Problem id="problem">{problem.text}</Problem>}
        <button className="btn btn-red" disabled={pending} aria-busy={pending}>{pending ? (isNew ? "Creating your account" : "Signing in") : isNew ? "Create account" : "Sign in"}</button>
      </form>
      <button type="button" className="btn-quiet btn justify-self-start" onClick={() => {
        setProblem(null);
        const to = new URLSearchParams(params);
        if (isNew) to.delete("new"); else to.set("new", "");
        setParams(to, { replace: true });
      }}>{isNew ? "I have an account" : "Create an account"}</button>
    </main>
  );
}
