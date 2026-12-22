import { useSignInWithUsernamePassword, useSignUpWithUsernamePassword } from "@convex-dev/auth/methods/username-password/react";
import { useConvexAuth } from "convex/react";
import { type FormEvent, useState } from "react";
import { Navigate, useSearchParams } from "react-router";
import { api } from "../../convex/_generated/api";
import { Problem, useTitle, Wordmark } from "../views/bits";

const WORDS: Record<string, string> = {
  PASSWORD_TOO_SHORT: "Use at least 8 characters for the password.",
  PASSWORD_TOO_LONG: "That password is too long.",
  PASSWORD_HAS_SURROUNDING_WHITESPACE: "The password starts or ends with a space. Remove it.",
  PASSWORD_TOO_COMMON: "That password is on every guess list. Pick another.",
  USERNAME_TOO_SHORT: "That username is too short.",
  USERNAME_TOO_LONG: "That username is too long.",
  USERNAME_HAS_SURROUNDING_WHITESPACE: "The username starts or ends with a space. Remove it.",
  USERNAME_HAS_INVALID_CHARACTERS: "Usernames can use letters, numbers, dashes and underscores.",
  USERNAME_TAKEN: "Someone has that username already.",
  INVALID_CREDENTIALS: "That username and password don't match.",
  USER_NOT_FOUND: "That username and password don't match.",
};

export function SignIn() {
  const [params, setParams] = useSearchParams();
  const isNew = params.has("new");
  useTitle(isNew ? "Create an account | My Bad" : "Sign in | My Bad");
  const { isAuthenticated } = useConvexAuth();
  const { signIn, pending: signingIn } = useSignInWithUsernamePassword(api.auth);
  const { signUp, pending: signingUp } = useSignUpWithUsernamePassword(api.auth);
  const [problem, setProblem] = useState<string | null>(null);
  const pending = signingIn || signingUp;

  const next = params.get("next");
  // Only our own pages: an address from outside must not steer the redirect.
  if (isAuthenticated) return <Navigate to={next && /^\/(incidents|setup)(\/[\w]+)?$/.test(next) ? next : isNew ? "/setup" : "/incidents"} replace />;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const input = { username: String(form.get("username")), password: String(form.get("password")) };
    setProblem(null);
    try {
      const result = isNew ? await signUp(input) : await signIn(input);
      if (result.status === "error") {
        const { userError } = result;
        setProblem(userError.error === "RATE_LIMITED" ? "Too many tries. Wait a minute and try again." : WORDS[userError.error] ?? "That didn't work. Try again.");
      }
    } catch {
      setProblem("The server didn't answer. Check your connection and try again.");
    }
  };

  return (
    <main className="mx-auto grid min-h-dvh max-w-[27rem] content-center gap-6 px-5 py-10">
      <div><Wordmark /></div>
      <h1 className="shout text-[4rem] uppercase">{isNew ? "Get a box" : "Welcome back"}</h1>
      <form onSubmit={submit} className="label-card grid gap-4 p-5 sm:p-6">
        <div>
          <label htmlFor="username" className="font-bold">Username</label>
          <input id="username" name="username" required autoComplete="username" autoCapitalize="none" spellCheck={false} className="field mt-1.5" />
        </div>
        <div>
          <label htmlFor="password" className="font-bold">Password</label>
          <input id="password" name="password" type="password" required autoComplete={isNew ? "new-password" : "current-password"} className="field mt-1.5" />
          {isNew && <p className="mt-1.5 text-[0.92rem] text-soft">There's no email on file, so a lost password can't be reset. Save it somewhere.</p>}
        </div>
        {problem && <Problem>{problem}</Problem>}
        <button className="btn btn-red" disabled={pending}>{pending ? "One moment" : isNew ? "Create account" : "Sign in"}</button>
      </form>
      <button type="button" className="btn-quiet btn justify-self-start" onClick={() => { setProblem(null); setParams(isNew ? {} : { new: "" }); }}>
        {isNew ? "I have an account" : "Create an account"}
      </button>
    </main>
  );
}
