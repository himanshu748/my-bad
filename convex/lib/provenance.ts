import type { Turn } from "./evidence";
import { samePath } from "./paths";

/** Where commits, checkpoints and transcripts come from. */
export interface Commit {
  sha: string;
  subject: string;
  at: string;
  /** From the `Entire-Checkpoint:` trailer. */
  checkpointIds: string[];
}
export interface SessionInfo {
  agent: string;
  model?: string;
  sessionId?: string;
  checkpointId: string;
  prompt?: string;
  at?: string;
  agentPercentage?: number;
}
export interface Provenance {
  label: string;
  commits(path: string, ref: string): Promise<Commit[]>;
  /** Null when the far end doesn't say. */
  defaultBranch(): Promise<string | null>;
  /** The commit's patch for one file, or null when it can't be read. */
  patch(sha: string, path: string): Promise<string | null>;
  sessions(commit: Commit): Promise<{ info: SessionInfo; files: string[] }[]>;
  transcript(info: SessionInfo): Promise<Turn[]>;
}

/** Worth trying again: the far end is busy, down or slow. */
export class RetryLater extends Error {}
/** The person has to change something (a wrong secret, a missing repo). */
export class SetupProblem extends Error {}

export const trailers = (message: string): string[] =>
  [...message.matchAll(/^Entire-Checkpoint:\s*([0-9A-Za-z]{8,32})\s*$/gm)].map((m) => m[1]!);

const squash = (s: string) => s.replace(/\s+/g, "");

export function patchAdds(patch: string, codeLine: string): boolean {
  const wanted = squash(codeLine);
  if (wanted.length < 4) return false;
  return patch.split("\n").some((l) => l.startsWith("+") && !l.startsWith("+++") && squash(l.slice(1)) === wanted);
}

export interface Found {
  path: string;
  commit: Commit;
  addedTheLine: boolean;
  session?: SessionInfo;
  turns: Turn[];
}

/**
 * Finds who wrote the line that crashed.
 *
 * Sentry sends the text of the crashing line, so the search looks for the
 * commit whose diff added that exact line. Line numbers drift; text doesn't.
 * When no diff matches, the newest commit with an AI session is used and the
 * result says so.
 */
export async function trace(
  source: Provenance,
  target: { paths: string[]; ref: string; codeLine?: string },
): Promise<Found | null> {
  for (const path of target.paths) {
    const commits = await source.commits(path, target.ref);
    if (commits.length === 0) continue;

    let culprit: Commit | undefined;
    if (target.codeLine) {
      for (const [i, c] of commits.slice(0, 12).entries()) {
        const patch = await source.patch(c.sha, path);
        // The first commit has no parent to compare with: it added every line.
        const oldest = i === commits.length - 1;
        if (patch === null ? oldest && !culprit : patchAdds(patch, target.codeLine)) { culprit = c; break; }
      }
    }

    const order = culprit ? [culprit] : commits.slice(0, 8);
    for (const commit of order) {
      const sessions = await source.sessions(commit);
      const match = sessions.find((s) => s.files.some((f) => samePath(f, path))) ?? sessions[0];
      if (!match) continue;
      const turns = await source.transcript(match.info);
      return { path, commit, addedTheLine: culprit !== undefined, session: match.info, turns };
    }
    // Real history, but no AI session behind it. Say that instead of guessing.
    return { path, commit: culprit ?? commits[0]!, addedTheLine: culprit !== undefined, turns: [] };
  }
  return null;
}
