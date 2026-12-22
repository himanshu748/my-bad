import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { duration } from "../../convex/lib/words";
import { errorText } from "../lib/format";
import { useSignOut } from "../lib/useSignOut";
import { Frame } from "../views/Frame";
import { IncidentView } from "../views/IncidentView";
import { ShareView } from "../views/ShareView";
import { useTitle, Working } from "../views/bits";
import { NotFound } from "./Oops";

export function IncidentPage({ id }: { id: string }) {
  const data = useQuery(api.incidents.get, { incidentId: id });
  useTitle(`${data?.apologies[0]?.icing ?? "An apology"} | My Bad`);
  const answer = useMutation(api.incidents.answer);
  const publish = useMutation(api.incidents.publish);
  const remove = useMutation(api.incidents.remove);
  const video = useMutation(api.video.make);
  const go = useNavigate();
  const signOut = useSignOut();
  const [problem, setProblem] = useState<string | null>(null);
  if (data === undefined) return <Frame onSignOut={signOut}><Working what="Opening the box" /></Frame>;
  if (data === null) return <NotFound />;
  const incidentId = data.incident.id as Id<"incidents">;
  const guard = (work: () => Promise<unknown>) => { setProblem(null); void work().catch((e: unknown) => setProblem(errorText(e))); };
  return (
    <Frame onSignOut={signOut}>
      <IncidentView
        data={data} heading={data.appName} canFollowFix={data.canFollowFix} probationLabel={duration(data.probationMinutes)}
        onAnswer={async (a, extra) => { await answer({ incidentId, answer: a, ...extra }); }}
        aside={data.apologies.length > 0 && (
          <ShareView
            data={data} problem={problem}
            onPublish={(on) => guard(() => publish({ incidentId, on }))}
            onVideo={() => guard(() => video({ incidentId }))}
            onDelete={() => guard(async () => { await remove({ incidentId }); await go("/incidents"); })}
          />
        )}
      />
    </Frame>
  );
}
