import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useSignOut } from "../lib/useSignOut";
import { Frame } from "../views/Frame";
import { ShelfView } from "../views/ShelfView";
import { useTitle, Working } from "../views/bits";

export function ShelfPage() {
  useTitle("Apologies | My Bad");
  const signOut = useSignOut();
  const incidents = useQuery(api.incidents.list);
  const apps = useQuery(api.apps.list);
  const chats = useQuery(api.chats.list);
  return (
    <Frame onSignOut={signOut}>
      {incidents && apps && chats
        ? <ShelfView incidents={incidents} hasApp={apps.some((a) => a.hasSentrySecret)} hasChat={chats.chats.length > 0} />
        : <Working what="Fetching your cakes" />}
    </Frame>
  );
}
