/**
 * Transcripts can hold secrets a person pasted to their agent. Everything is
 * scrubbed before it is stored, sent to a model or quoted.
 */
const RULES: [RegExp, string][] = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, "[private key]"],
  [/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{4,}/g, "[token]"],
  [/\b(?:AKIA|ASIA|AIza)[A-Za-z0-9_-]{14,}/g, "[key]"],
  // The digit keeps ordinary hyphenated words, like sk-learn-pipelines, readable.
  [/\b(?:sk|pk|rk|ghp|gho|ghs|ghu|github_pat|glpat|xox[abpr]|ent_svc|sntrys|sntryu|npm|hf|r8|whsec|re)[-_](?=[A-Za-z0-9_-]{0,80}\d)[A-Za-z0-9_-]{14,}/g, "[key]"],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9+/=._~-]{12,}/gi, "$1 [token]"],
  [/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@:]+:[^\s/@]+@/gi, "$1[login]@"],
  [/\b((?:[A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASSWD|API_?KEY|PRIVATE_?KEY)[A-Z0-9_]*)\s*[:=]\s*)["']?[^\s"',;]{6,}["']?/gi, "$1[hidden]"],
  [/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, "[email]"],
  [/(\/(?:Users|home)\/)[^/\s"']+/g, "$1[name]"],
  [/\b(?:\d[ -]?){13,19}\b/g, "[number]"],
  [/\b[A-Fa-f0-9]{48,}\b/g, "[hash]"],
];

export function redact(text: string): string {
  return RULES.reduce((t, [pattern, to]) => t.replace(pattern, to), text);
}
