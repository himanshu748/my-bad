import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useTitle } from "../views/bits";
import { Frame, Loading } from "../views/Frame";
import { needsYou, ShelfView } from "../views/ShelfView";

export function ShelfPage() {
  const incidents = useQuery(api.incidents.list);
  const apps = useQuery(api.apps.list);
  const chats = useQuery(api.chats.list);
  const waiting = incidents?.filter(needsYou).length ?? 0;
  useTitle(`${waiting > 0 ? `(${waiting}) ` : ""}Apologies | My Bad`);
  return (
    <Frame>
      {incidents && apps && chats
        ? <ShelfView incidents={incidents} hasApp={apps.length > 0} hasSentry={apps.some((a) => a.hasSentrySecret)} hasChat={chats.chats.length > 0} />
        : <Loading what="Fetching your cakes" shape="cake" />}
    </Frame>
  );
}
