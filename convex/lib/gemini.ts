import { timedFetch } from "./http";

/** Gemini's free tier, asked for JSON. Every caller has a plan for `null`. */

const MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest"];

export const modelReady = () => Boolean(process.env.GEMINI_API_KEY);

export async function askJson<T>(args: {
  system: string;
  prompt: string;
  schema: object;
  maxTokens?: number;
}): Promise<{ value: T; model: string } | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  for (const model of MODELS) {
    try {
      const res = await timedFetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: args.system }] },
          contents: [{ role: "user", parts: [{ text: args.prompt }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: args.maxTokens ?? 4096,
            responseMimeType: "application/json",
            responseSchema: args.schema,
          },
        }),
      }, 45_000);
      if (!res.ok) {
        console.warn(`gemini ${model} answered ${res.status}`);
        continue;
      }
      const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      return { value: JSON.parse(text) as T, model };
    } catch (e) {
      console.warn(`gemini ${model} failed: ${e instanceof Error ? e.name : "unknown"}`);
    }
  }
  return null;
}
