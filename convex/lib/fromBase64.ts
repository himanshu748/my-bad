/**
 * Convex's bundler writes `.wasm` imports as `Uint8Array.fromBase64(...)`, which the
 * Node.js that runs our actions doesn't have yet. Import this before any `.wasm` file.
 */
const bytes = Uint8Array as typeof Uint8Array & { fromBase64?: (text: string) => Uint8Array };
bytes.fromBase64 ??= (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export {};
