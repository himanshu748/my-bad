import { CAKE_H, CAKE_W, iceLines, iceSize } from "../../shared/cake/art";
import type { Baked } from "./bake";

/** Lights a baked cake in WebGL and moves from one cake to the next. */

const VERT = `attribute vec2 p; varying vec2 uv; void main(){ uv = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }`;
const FRAG = `precision highp float;
varying vec2 uv;
uniform sampler2D a0, r0, a1, r1;
uniform vec3 light;      // x, y in cake space, z height
uniform float t;         // 0 old cake, 1 new cake
uniform float sweep;     // 1 when icing is being written
uniform vec3 lines;      // first baseline, line height, count
uniform vec2 px;
float mask(vec2 q){
  if (sweep < .5) return smoothstep(0., 1., t);
  // Undo the icing's tilt, then reveal line by line, left to right.
  float s = -.0384; vec2 c = q - vec2(${CAKE_W / 2}., ${CAKE_H / 2}.);
  vec2 r = vec2(c.x*cos(s) + c.y*sin(s), -c.x*sin(s) + c.y*cos(s)) + vec2(${CAKE_W / 2}., ${CAKE_H / 2}.);
  float line = clamp(floor((r.y - lines.x) / lines.y + 1.), 0., lines.z - 1.);
  float head = t * lines.z - line;
  return smoothstep(0., 26., mix(90., ${CAKE_W - 60}., clamp(head, 0., 1.)) - r.x + 13.);
}
void main(){
  float m = mask(uv * vec2(${CAKE_W}., ${CAKE_H}.));
  vec4 base = mix(texture2D(a0, uv), texture2D(a1, uv), m);
  vec4 rel = mix(texture2D(r0, uv), texture2D(r1, uv), m);
  vec3 n; n.xy = rel.xy * 2. - 1.; n.z = sqrt(max(0., 1. - dot(n.xy, n.xy)));
  vec3 L = normalize(vec3((light.xy - uv) * vec2(1.333, 1.), light.z));
  vec3 H = normalize(L + vec3(0., 0., 1.));
  float diff = max(0., dot(n, L));
  float spec = pow(max(0., dot(n, H)), 70.);
  // March a few steps toward the light: taller icing casts on what's behind it.
  float sh = 0.;
  for (int i = 1; i <= 7; i++) {
    float k = float(i);
    vec2 q = uv + L.xy / max(L.z, .35) * px * k * 2.6;
    float hh = mix(texture2D(r0, q).z, texture2D(r1, q).z, m);
    sh = max(sh, clamp((hh - rel.z - k * .012) * 2.4, 0., 1.) * (1. - k * .09));
  }
  float lit = (.5 + diff * .76) * (1. - sh * .42);
  vec3 col = base.rgb * vec3(lit, lit, lit * .94 + .06) + spec * .34 * (1. - sh);
  gl_FragColor = vec4(min(col, 1.) * base.a, base.a);
}`;

export interface Light { x: number; y: number; z: number }

export class CakeLight {
  private gl: WebGLRenderingContext;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private tex: WebGLTexture[];
  private has = false;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
    if (!gl) throw new Error("no webgl");
    this.gl = gl;
    const program = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "link");
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    for (const name of ["a0", "r0", "a1", "r1", "light", "t", "sweep", "lines", "px"]) this.u[name] = gl.getUniformLocation(program, name);
    this.tex = [0, 1, 2, 3].map((i) => {
      const t = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    });
    gl.uniform1i(this.u.a0!, 0); gl.uniform1i(this.u.r0!, 1); gl.uniform1i(this.u.a1!, 2); gl.uniform1i(this.u.r1!, 3);
  }

  private upload(unit: number, src: TexImageSource) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[unit]!);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  }

  /** Makes `to` the next cake; `from` is what is on show now. */
  load(from: Baked | null, to: Baked, text: string) {
    const { gl } = this;
    const start = from ?? to;
    this.upload(0, start.albedo); this.upload(1, start.relief); this.upload(2, to.albedo); this.upload(3, to.relief);
    gl.canvas.width = to.w;
    gl.canvas.height = to.h;
    gl.viewport(0, 0, to.w, to.h);
    gl.uniform2f(this.u.px!, 1 / to.w, 1 / to.h);
    const l = iceLines(text);
    const size = iceSize(l);
    const lh = size * 1.1;
    gl.uniform3f(this.u.lines!, CAKE_H / 2 - ((l.length - 1) * lh) / 2 + size * 0.42, lh, l.length);
    this.has = true;
  }

  paint(light: Light, t: number, sweep: boolean) {
    if (!this.has) return;
    const { gl } = this;
    gl.uniform3f(this.u.light!, light.x, light.y, light.z);
    gl.uniform1f(this.u.t!, t);
    gl.uniform1f(this.u.sweep!, sweep ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    for (const t of this.tex) this.gl.deleteTexture(t);
  }
}
