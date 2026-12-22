/** `fetch` with a deadline, using only what every Convex runtime has. */
export async function timedFetch(url: string, init: RequestInit, ms: number): Promise<Response> {
  const stop = typeof AbortController === "undefined" ? undefined : new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`no answer in ${ms / 1000} s`));
      stop?.abort();
    }, ms);
  });
  try {
    return await Promise.race([fetch(url, { ...init, ...(stop ? { signal: stop.signal } : {}) }), late]);
  } finally {
    clearTimeout(timer);
  }
}
