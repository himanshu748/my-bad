import { useEffect, useRef, useState } from "react";
import type { Gel } from "../../shared/cake/art";
import { shade, reliefFrom } from "../../shared/cake/relief";
import { type Baked, bake } from "./bake";
import { CakeLight, type Light } from "./light";

interface Props {
  text: string;
  gel?: Gel;
  eaten?: number;
  seed?: string;
  /** Texture width in pixels. */
  width?: number;
  /** Pipe new text on instead of cutting to it. */
  write?: boolean;
  /** The light follows the pointer. Off for thumbnails. */
  live?: boolean;
  className?: string;
}

const REST: Light = { x: 0.22, y: 0.1, z: 0.62 };
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The apology, in icing. */
export function Cake({ text, gel = "red", eaten = 0, seed = "my-bad", width = 1000, write = false, live = true, className = "" }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<{ light: CakeLight | null; now: Baked | null; text: string; draw: () => void } | null>(null);
  const [ready, setReady] = useState(false);
  // Thumbnails are lit once on the CPU: browsers allow few WebGL canvases.
  const [glFailed, setGlFailed] = useState(false);
  const gl = live && !glFailed;

  // One engine per canvas. It draws only while something moves.
  useEffect(() => {
    const canvas = canvasRef.current!;
    let light: CakeLight | null = null;
    // A canvas that has tried WebGL can't switch to 2D, so a failure swaps it.
    if (gl) try { light = new CakeLight(canvas); } catch { queueMicrotask(() => setGlFailed(true)); return; }
    const state = { light, now: null as Baked | null, text: "", draw: () => {} };
    engine.current = state;
    if (!light) return;

    const at = { ...REST };
    const want = { ...REST };
    let raf = 0;
    const loop = () => {
      raf = 0;
      at.x += (want.x - at.x) * 0.1;
      at.y += (want.y - at.y) * 0.1;
      at.z += (want.z - at.z) * 0.1;
      const a = anim.current;
      const t = a ? Math.min(1, (performance.now() - a.start) / a.ms) : 1;
      light.paint(at, a?.sweep ? t : t * t * (3 - 2 * t), a?.sweep ?? false);
      if (a && t >= 1) anim.current = null;
      if (anim.current || Math.abs(want.x - at.x) + Math.abs(want.y - at.y) + Math.abs(want.z - at.z) > 0.002) raf = requestAnimationFrame(loop);
    };
    state.draw = () => { raf ||= requestAnimationFrame(loop); };

    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200) return;
      want.x = Math.min(1.5, Math.max(-0.5, (e.clientX - r.left) / r.width));
      want.y = Math.min(1.5, Math.max(-0.5, (e.clientY - r.top) / r.height));
      want.z = 0.5;
      state.draw();
    };
    const rest = () => { Object.assign(want, REST); state.draw(); };
    if (!still()) {
      addEventListener("pointermove", move, { passive: true });
      document.documentElement.addEventListener("pointerleave", rest);
    }
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", rest);
      light.dispose();
      engine.current = null;
    };
  }, [gl]);

  const anim = useRef<{ start: number; ms: number; sweep: boolean } | null>(null);

  useEffect(() => {
    let gone = false;
    void bake({ text, gel, eaten, seed }, width).then((next) => {
      const e = engine.current;
      if (gone || !e) return;
      if (!e.light) {
        // No WebGL: light it once on the CPU. Same maths, fixed lamp.
        const canvas = canvasRef.current!;
        const ctx = canvas.getContext("2d")!;
        canvas.width = next.w;
        canvas.height = next.h;
        const flat = next.albedo.getContext("2d")!.getImageData(0, 0, next.w, next.h).data;
        const n = next.relief.data;
        const rel = reliefFrom(n, next.w, next.h);
        for (let i = 0; i < next.w * next.h; i++) {
          rel.normal[i * 3] = n[i * 4]! / 127.5 - 1;
          rel.normal[i * 3 + 1] = n[i * 4 + 1]! / 127.5 - 1;
          rel.normal[i * 3 + 2] = Math.sqrt(Math.max(0, 1 - rel.normal[i * 3]! ** 2 - rel.normal[i * 3 + 1]! ** 2));
          rel.height[i] = n[i * 4 + 2]! / 255;
        }
        ctx.putImageData(new ImageData(new Uint8ClampedArray(shade(flat, rel)), next.w, next.h), 0, 0);
      } else {
        const piping = write && e.text !== text && !still();
        e.light.load(e.now, next, text);
        anim.current = e.now && !still() ? { start: performance.now(), ms: piping ? 500 + text.length * 45 : 420, sweep: piping } : null;
        e.now = next;
        e.text = text;
        e.draw();
      }
      setReady(true);
    });
    return () => { gone = true; };
  }, [text, gel, eaten, seed, width, write, gl]);

  return (
    <canvas
      key={gl ? "gl" : "flat"}
      ref={canvasRef}
      role="img"
      aria-label={`A sheet cake iced with the words: ${text}${eaten > 0 ? `. ${eaten} of 12 slices are gone` : ""}`}
      className={`block aspect-[4/3] w-full rounded-[4%] transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"} ${className}`}
    />
  );
}
