import { editedFiles } from "./entire";
import { timedFetch } from "./http";
import type { Turn } from "./evidence";
import { RetryLater, SetupProblem, trailers, type Commit, type Provenance, type SessionInfo } from "./provenance";

/**
 * Entire keeps checkpoints in the repository itself, as ordinary git refs. So
 * a public GitHub repo with Entire capture works with no secrets at all.
 */

// Someone else's JSON: every field is checked where it is read.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;
const API = "https://api.github.com";
const MAX_TRANSCRIPT = 6_000_000;

export class GitHubCheckpoints implements Provenance {
  label = "Entire checkpoints on GitHub";
  constructor(private repo: string, private token?: string) {}

  private cleared = false;
  /**
   * The token belongs to whoever runs My Bad and may open their private repos.
   * Anyone can type a repo name, so only a public one may be read with it.
   */
  private async mustBePublic(): Promise<void> {
    if (this.cleared || !this.token) return;
    const res = await this.get("");
    const repo = res.ok ? ((await res.json()) as Json) : {};
    if (repo.private !== false) throw this.notPublic();
    this.cleared = true;
  }
  private notPublic = () => new SetupProblem(`GitHub has no public repository called ${this.repo}. Private ones need an Entire service account.`);

  private async get(path: string, accept = "application/vnd.github+json"): Promise<Response> {
    let res: Response;
    try {
      res = await timedFetch(`${API}/repos/${this.repo}${path}`, {
        headers: { Accept: accept, "User-Agent": "my-bad", "X-GitHub-Api-Version": "2022-11-28", ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}) },
      }, 20_000);
    } catch (e) {
      throw new RetryLater(`GitHub didn't answer: ${e instanceof Error ? e.name : "network error"}`);
    }
    if (res.status === 429 || res.status >= 500 || (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0")) {
      throw new RetryLater(`GitHub is rate limiting us (${res.status})`);
    }
    if (res.status === 401 || res.status === 403) throw new SetupProblem(`GitHub refused to show ${this.repo} (${res.status}).`);
    return res;
  }

  async defaultBranch(): Promise<string | null> {
    const res = await this.get("");
    const name = res.ok ? ((await res.json()) as Json).default_branch : null;
    return typeof name === "string" ? name : null;
  }

  async commits(path: string, ref: string): Promise<Commit[]> {
    await this.mustBePublic();
    const res = await this.get(`/commits?${new URLSearchParams({ path, sha: ref, per_page: "30" })}`);
    if (res.status === 404) {
      const repo = await this.get("");
      if (repo.status === 404) throw this.notPublic();
      return [];
    }
    if (!res.ok) return [];
    return ((await res.json()) as Json[]).map((c) => ({
      sha: String(c.sha),
      subject: String(c.commit?.message ?? "").split("\n")[0]!.slice(0, 200),
      at: String(c.commit?.committer?.date ?? ""),
      checkpointIds: trailers(String(c.commit?.message ?? "")),
    }));
  }

  async patch(sha: string, path: string): Promise<string | null> {
    const res = await this.get(`/commits/${sha}`);
    if (!res.ok) return null;
    const file = (((await res.json()) as Json).files as Json[] | undefined)?.find((f) => f.filename === path);
    return typeof file?.patch === "string" ? file.patch : null;
  }

  /** ULIDs have a ref each; older hex ids share one branch. */
  private async folder(id: string): Promise<{ ref: string; dir: string } | null> {
    if (id.length === 26) {
      const res = await this.get(`/git/ref/entire/checkpoints/${id.slice(-2)}/${id}`);
      if (!res.ok) return null;
      return { ref: String(((await res.json()) as Json).object?.sha), dir: "" };
    }
    return { ref: "entire/checkpoints/v1", dir: `${id.slice(0, 2)}/${id.slice(2)}/` };
  }

  private async file(at: { ref: string; dir: string }, name: string): Promise<string | null> {
    const path = (at.dir + name).split("/").map(encodeURIComponent).join("/");
    const res = await this.get(`/contents/${path}?ref=${encodeURIComponent(at.ref)}`, "application/vnd.github.raw+json");
    if (!res.ok) return null;
    if (Number(res.headers.get("content-length") ?? 0) > MAX_TRANSCRIPT) return null;
    return await res.text();
  }

  async sessions(commit: Commit): Promise<{ info: SessionInfo; files: string[] }[]> {
    for (const id of commit.checkpointIds) {
      const at = await this.folder(id);
      const raw = at && (await this.file(at, "metadata.json"));
      if (!at || !raw) continue;
      const files = (JSON.parse(raw).files_touched ?? []) as string[];
      const inner = await this.file(at, "0/metadata.json");
      const s = (inner ? JSON.parse(inner) : {}) as Json;
      const prompt = await this.file(at, "0/prompt.txt");
      return [{
        files,
        info: {
          agent: String(s.agent ?? "AI agent"),
          checkpointId: id,
          ...(s.model ? { model: String(s.model) } : {}),
          ...(s.session_id ? { sessionId: String(s.session_id) } : {}),
          ...(prompt ? { prompt: prompt.slice(0, 2000) } : {}),
          ...(s.created_at ? { at: String(s.created_at) } : {}),
          ...(typeof s.initial_attribution?.agent_percentage === "number" ? { agentPercentage: s.initial_attribution.agent_percentage as number } : {}),
        },
      }];
    }
    return [];
  }

  async transcript(info: SessionInfo): Promise<Turn[]> {
    const at = await this.folder(info.checkpointId);
    const raw = at && (await this.file(at, "0/transcript.jsonl"));
    return raw ? readCompactTranscript(raw) : [];
  }
}

/** One JSON object per line: `{type, ts, content: [{text} | {type: "tool_use", ...}]}`. */
export function readCompactTranscript(raw: string): Turn[] {
  const turns: Turn[] = [];
  for (const line of raw.split("\n")) {
    if (line.trim() === "") continue;
    let row: Json;
    try { row = JSON.parse(line) as Json; } catch { continue; }
    if (row.type !== "user" && row.type !== "assistant") continue;
    const blocks = (Array.isArray(row.content) ? row.content : [{ text: String(row.content ?? "") }]) as Json[];
    const text = blocks.filter((b) => typeof b.text === "string" && (b.type === undefined || b.type === "text")).map((b) => b.text).join("\n");
    const edits = editedFiles(blocks.filter((b) => b.type === "tool_use" || (b.name && b.input)));
    turns.push({
      role: row.type === "user" ? "person" : "agent",
      text,
      ...(row.ts ? { at: String(row.ts) } : {}),
      ...(edits.length > 0 ? { edits } : {}),
    });
  }
  return turns;
}
