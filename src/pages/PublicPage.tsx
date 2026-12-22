import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { Link } from "react-router";
import { api } from "../../convex/_generated/api";
import { visitorId } from "../lib/env";
import { Nav, useTitle, Working } from "../views/bits";
import { PublicView } from "../views/PublicView";
import { NotFound } from "./Oops";

export function PublicPage({ slug }: { slug: string }) {
  const [voterId] = useState(visitorId);
  const data = useQuery(api.wall.get, { slug, voterId });
  const vote = useMutation(api.wall.vote);
  useTitle(data ? `${data.icing} | My Bad` : "My Bad");
  if (data === null) return <NotFound />;
  return (
    <>
      <Nav><Link to="/" className="btn btn-ink">Get your own apology</Link></Nav>
      <main className="mx-auto max-w-[84rem] px-5 pt-6 pb-20 md:px-8 md:pt-12">
        {data ? <PublicView data={data} onVote={(forgive) => void vote({ slug, voterId, forgive })} /> : <Working what="Opening the box" />}
      </main>
    </>
  );
}
