import { timedFetch } from "./http";
import type { Turn } from "./evidence";
import { RetryLater, SetupProblem, trailers, type Commit, type Provenance, type SessionInfo } from "./provenance";

/** Entire's REST API, read only, signed in as a service account. */

export interface EntireLogin { secret: string; accountId: string }
export interface EntireRepo { id: string; altId?: string; api: string }
// Someone else's JSON: every field is checked where it is read.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/i;

export function parseSecret(secret: string): { region: string; accountId: string } | null {
  // ent_svc_<region>_<account ULID>_<secret ULID>_<random>
  const p = secret.trim().split("_");
  if (p[0] !== "ent" || p[1] !== "svc" || !/^[a-z]{2,8}$/.test(p[2] ?? "") || !ULID.test(p[3] ?? "")) return null;
  return { region: p[2]!, accountId: `svc_${p[3]!.toUpperCase()}` };
}

async function read(url: string, init: RequestInit, what: string): Promise<Response> {
  let res: Response;
  try {
    res = await timedFetch(url, init, 20_000);
  } catch (e) {
    throw new RetryLater(`Entire didn't answer (${what}): ${e instanceof Error ? e.name : "network error"}`);
  }
  if (res.status === 429 || res.status >= 500) throw new RetryLater(`Entire is busy (${what}, ${res.status})`);
  if (res.status === 401 || res.status === 403) throw new SetupProblem(`Entire refused the service account (${what}, ${res.status}). Check that it can read this repository.`);
  return res;
}

export class EntireClient implements Provenance {
  label = "Entire";
  private constructor(private token: string, private repo: EntireRepo) {}

  static async connect(login: EntireLogin, repoPath: string): Promise<EntireClient> {
    const parsed = parseSecret(login.secret);
    if (!parsed) throw new SetupProblem("That isn't an Entire service account secret. It starts with ent_svc_.");
    const authUrl = `https://${parsed.region}.auth.entire.io`;

    const res = await read(`${authUrl}/oauth/token`, {
      method: "POST",
      headers: { Authorization: `Basic ${btoa("entire-cli:")}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
        subject_token_type: "urn:ietf:params:oauth:token-type:access_token",
        subject_token: login.secret,
        audience: authUrl,
        resource: login.accountId,
      }).toString(),
    }, "sign in");
    const signedIn = (await res.json().catch(() => ({}))) as Json;
    if (!res.ok || typeof signedIn.access_token !== "string") throw new SetupProblem("Entire didn't accept the service account secret.");
    const token: string = signedIn.access_token;

    const list = await read(`${authUrl}/api/v1/repos?filter=${encodeURIComponent(repoPath)}`, { headers: { Authorization: `Bearer ${token}` } }, "find the repository");
    if (!list.ok) throw new SetupProblem(`Entire couldn't look up ${repoPath} (${list.status}).`);
    const repos = ((await list.json()) as Json).repos as Json[] | null;
    const name = repoPath.split("/").at(-1)!.toLowerCase();
    const entry = (repos ?? []).find((r) => String(r.name).toLowerCase() === name);
    if (!entry) throw new SetupProblem(`The Entire service account can't see ${repoPath}. Mirror it on Entire and grant the account read access.`);
    const primary = entry.primaries?.processing as string | undefined;
    const placements = (entry.placements ?? []) as Json[];
    const placement = placements.find((p) => p.id === primary) ?? placements[0];
    if (typeof placement?.apiBaseUrl !== "string") throw new RetryLater("Entire is still setting this repository up");
    const api = new URL(placement.apiBaseUrl);
    if (api.protocol !== "https:" || !api.hostname.endsWith(".entire.io")) throw new SetupProblem("Entire answered with an unexpected address.");
    return new EntireClient(token, {
      id: String(entry.id),
      ...(primary && primary !== entry.id ? { altId: String(primary) } : {}),
      api: `${api.origin}/api/v1`,
    });
  }

  /** The directory id and the regional id can differ, so a 404 tries the other. */
  private async get(path: (id: string) => string, what: string): Promise<Response> {
    const go = (id: string) => read(`${this.repo.api}${path(id)}`, { headers: { Authorization: `Bearer ${this.token}` } }, what);
    const res = await go(this.repo.id);
    return res.status === 404 && this.repo.altId ? await go(this.repo.altId) : res;
  }

  private async json(path: (id: string) => string, what: string): Promise<Json | null> {
    const res = await this.get(path, what);
    if (res.status === 404 || res.status === 422) return null;
    if (!res.ok) throw new RetryLater(`Entire answered ${res.status} (${what})`);
    return (await res.json()) as Json;
  }

  async defaultBranch(): Promise<string | null> { return null; }

  async commits(path: string, ref: string): Promise<Commit[]> {
    const q = new URLSearchParams({ ref, path, parseTrailers: "true", pageSize: "30" });
    const body = await this.json((id) => `/git/repos/${id}/commits?${q}`, "commits");
    return ((body?.commits ?? []) as Json[]).map((c) => {
      const fromTrailers = ((c.trailers ?? []) as Json[]).filter((t) => String(t.key).toLowerCase() === "entire-checkpoint").map((t) => String(t.value).trim());
      return {
        sha: String(c.sha),
        subject: String(c.message ?? "").split("\n")[0]!.slice(0, 200),
        at: String(c.committer?.date ?? c.author?.date ?? ""),
        checkpointIds: fromTrailers.length > 0 ? fromTrailers : trailers(String(c.message ?? "")),
      };
    });
  }

  async patch(sha: string, path: string): Promise<string | null> {
    const q = new URLSearchParams({ base: `${sha}^`, head: sha, path });
    const res = await this.get((id) => `/git/repos/${id}/diff?${q}`, "diff");
    return res.ok ? await res.text() : null;
  }

  async sessions(commit: Commit): Promise<{ info: SessionInfo; files: string[] }[]> {
    const body = await this.json((id) => `/repos/${id}/commits/${commit.sha}/checkpoints`, "checkpoints");
    return ((body?.checkpoints ?? []) as Json[]).flatMap((cp) =>
      ((cp.sessions ?? []) as Json[]).map((s) => ({
        files: (cp.filesTouched ?? []) as string[],
        info: {
          agent: String(s.agent || cp.agents?.[0] || "AI agent"),
          checkpointId: String(cp.checkpointId),
          ...(s.model ? { model: String(s.model) } : {}),
          ...(s.sessionId ? { sessionId: String(s.sessionId) } : {}),
          ...(s.prompt ? { prompt: String(s.prompt) } : {}),
          ...(s.createdAt || cp.createdAt ? { at: String(s.createdAt ?? cp.createdAt) } : {}),
          ...(typeof cp.attribution?.agentPercentage === "number" ? { agentPercentage: cp.attribution.agentPercentage as number } : {}),
        },
      })),
    );
  }

  async transcript(info: SessionInfo): Promise<Turn[]> {
    const body = await this.json((id) => `/repos/${id}/checkpoints/${encodeURIComponent(info.checkpointId)}/transcript`, "transcript");
    if (!body) return [];
    if (body.status === "pending" || body.status === "processing") throw new RetryLater("Entire is still reading this session");
    const sessions = (body.sessions ?? []) as Json[];
    const session = sessions.find((s) => s.sessionId === info.sessionId) ?? sessions[0];
    return ((session?.messages ?? []) as Json[]).map((m) => {
      const edits = editedFiles((m.toolCalls ?? []) as Json[]);
      return {
        role: m.role === "user" || m.role === "human" ? "person" as const : "agent" as const,
        text: String(m.content ?? ""),
        ...(m.timestamp ? { at: String(m.timestamp) } : {}),
        ...(edits.length > 0 ? { edits } : {}),
      };
    });
  }

  /** A Change on Entire: its state, and what its gates and reviewers say. */
  async change(number: number): Promise<ChangeState | null> {
    const body = await this.json((id) => `/repos/${id}/changes/${number}`, "change");
    if (!body) return null;
    const gates = (body.mergeability?.gates ?? []) as Json[];
    return {
      title: String(body.title ?? `Change ${number}`).slice(0, 160),
      status: body.merged_at ? "merged" : String(body.status ?? "open"),
      ...(typeof body.mergeability?.mergeable === "boolean" ? { mergeable: body.mergeability.mergeable as boolean } : {}),
      gates: gates.slice(0, 12).map((g) => ({
        key: String(g.gate_key ?? g.gate_type ?? "gate").slice(0, 60),
        outcome: String(g.outcome || g.status || "pending").slice(0, 40),
        blocking: g.blocking === true,
        ...(typeof g.finding_count === "number" ? { findings: g.finding_count as number } : {}),
      })),
    };
  }
}

export interface ChangeState {
  title: string;
  status: string;
  mergeable?: boolean;
  gates: { key: string; outcome: string; blocking: boolean; findings?: number }[];
}

/** Paths a tool call wrote to, across the agents Entire records. */
export function editedFiles(calls: Json[]): string[] {
  const out: string[] = [];
  for (const call of calls) {
    const input = (call.input ?? {}) as Json;
    const writes = /edit|write|patch|create|replace/i.test(String(call.name ?? "")) || (call.categories ?? []).includes("fileEdits");
    if (writes) {
      for (const k of ["file_path", "filePath", "path", "target_file", "filename"]) if (typeof input[k] === "string") out.push(input[k]);
    }
    const text = typeof input.input === "string" ? input.input : typeof input.patch === "string" ? input.patch : "";
    for (const m of text.matchAll(/\*\*\* (?:Update|Add) File: ([^\n\\"`]{1,300})/g)) out.push(m[1]!.trim());
    if (Array.isArray(call.operations)) out.push(...editedFiles(call.operations));
  }
  return [...new Set(out)];
}
