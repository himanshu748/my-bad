/** Maps a path from a stack trace to paths that may exist in the repo. */

const NOT_OURS = /(^|\/)(node_modules|\.vite|webpack|dist-packages|site-packages|vendor)(\/|$)|^(node:|native|<anonymous>|internal\/)/;

export function cleanFramePath(raw: string): string {
  let p = raw.trim();
  p = p.replace(/^(webpack|app|file|rsc|turbopack|vite):\/{2,3}/i, "");
  p = p.replace(/^https?:\/\/[^/]+\//i, "");
  p = p.replace(/[?#].*$/, "");
  p = p.replace(/^\(?[\w.-]+\)?\/\.\//, "");
  p = p.replace(/^(?:\.{1,2}\/|\/|~\/)+/, "");
  p = p.replace(/^(?:var\/task|app|usr\/src\/app|srv\/app|workspace|opt\/render\/project\/src)\//, "");
  p = p.replace(/^(?:home|Users)\/[^/]+\/(?:[^/]+\/)??(?=(?:src|app|lib|server|convex|api|packages|apps|public)\/)/, "");
  return p;
}

export const isOurCode = (path: string): boolean => path !== "" && !NOT_OURS.test(path);

/** Likeliest first. The caller stops at the first one that has history. */
export function repoPathCandidates(framePath: string, sourceRoot?: string): string[] {
  const p = cleanFramePath(framePath);
  if (!isOurCode(p)) return [];
  const root = sourceRoot?.replace(/^\/+|\/+$/g, "");
  const list = [
    ...(root ? [p.startsWith(`${root}/`) ? p : `${root}/${p}`] : []),
    p,
    ...["src", "public", "app", "server"].filter((d) => !p.startsWith(`${d}/`)).map((d) => `${d}/${p}`),
  ];
  return [...new Set(list)].slice(0, 6);
}

/** Same file, allowing one side to carry extra leading folders. */
export function samePath(a: string, b: string): boolean {
  const x = a.replace(/^\.?\/+/, "");
  const y = b.replace(/^\.?\/+/, "");
  return x === y || x.endsWith(`/${y}`) || y.endsWith(`/${x}`);
}
