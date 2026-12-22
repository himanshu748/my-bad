import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Frame } from "../views/Frame";
import { SetupView } from "../views/SetupView";
import { useTitle, Working } from "../views/bits";
import { useSignOut } from "../lib/useSignOut";

export function SetupPage() {
  useTitle("Setup | My Bad");
  const apps = useQuery(api.apps.list);
  const chats = useQuery(api.chats.list);
  const create = useMutation(api.apps.create);
  const update = useMutation(api.apps.update);
  const remove = useMutation(api.apps.remove);
  const unlink = useMutation(api.chats.unlink);
  const createCode = useMutation(api.chats.createCode);
  const test = useAction(api.apps.testHistory);
  const signOut = useSignOut();
  return (
    <Frame onSignOut={signOut}>
      {apps && chats ? (
        <SetupView apps={apps} chats={chats} act={{
          save: async (id, input) => { if (id) await update({ appId: id as Id<"apps">, ...input }); else await create(input); },
          remove: async (id) => { await remove({ appId: id as Id<"apps"> }); },
          test: (id, path) => test({ appId: id as Id<"apps">, path }),
          link: () => createCode(),
          unlink: async (id) => { await unlink({ chatId: id as Id<"chats"> }); },
        }} />
      ) : <Working what="Fetching your setup" />}
    </Frame>
  );
}
