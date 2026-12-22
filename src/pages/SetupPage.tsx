import { useAction, useMutation, useQuery } from "convex/react";
import { useNavigate } from "react-router";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { authWords } from "../lib/authWords";
import { useSignOut } from "../lib/useSignOut";
import { AccountView } from "../views/AccountView";
import { useTitle } from "../views/bits";
import { Frame, Loading } from "../views/Frame";
import { SetupView } from "../views/SetupView";

export function SetupPage() {
  useTitle("Setup | My Bad");
  const go = useNavigate();
  const apps = useQuery(api.apps.list);
  const chats = useQuery(api.chats.list);
  const me = useQuery(api.users.me);
  const create = useMutation(api.apps.create);
  const update = useMutation(api.apps.update);
  const setSecret = useMutation(api.apps.setSecret);
  const remove = useMutation(api.apps.remove);
  const practice = useMutation(api.apps.practice);
  const unlink = useMutation(api.chats.unlink);
  const createCode = useMutation(api.chats.createCode);
  const test = useAction(api.apps.testHistory);
  const changePassword = useMutation(api.auth.changePassword);
  const deleteAccount = useMutation(api.users.deleteAccount);
  const signOut = useSignOut();
  const app = (id: string) => id as Id<"apps">;
  return (
    <Frame>
      {apps && chats ? (
        <SetupView apps={apps} chats={chats} act={{
          save: async (id, input) => { if (id) await update({ appId: app(id), ...input }); else await create(input); },
          secret: async (id, kind, secret) => { await setSecret({ appId: app(id), kind, secret }); },
          remove: async (id) => { await remove({ appId: app(id) }); },
          test: (id, path) => test({ appId: app(id), path }),
          practice: async (id, path) => { await go(`/incidents/${await practice({ appId: app(id), path })}`); },
          link: () => createCode(),
          unlink: async (id) => { await unlink({ chatId: id as Id<"chats"> }); },
        }} account={<AccountView username={me?.username ?? null} act={{
          signOut,
          changePassword: async (currentPassword, newPassword) => {
            const r = await changePassword({ currentPassword, newPassword, signOutOtherSessions: true });
            return r.success ? null : r.userError.error === "INVALID_CREDENTIALS" ? "The current password isn't right." : authWords(r.userError.error);
          },
          deleteAccount: async (password) => {
            const no = await deleteAccount({ password });
            if (no) return no === "RATE_LIMITED" ? authWords(no) : "That password isn't right.";
            await signOut();
            await go("/");
            return null;
          },
        }} />} />
      ) : <Loading what="Fetching your setup" shape="cards" />}
    </Frame>
  );
}
