/**
 * The projection's renderer (ADR 0001): plain WebGL, one program, the points
 * of two forms and the blend between them done by the vertex shader. No
 * dependency, no 3D engine: no light, no shadow, no depth buffer.
 *
 * Losing the context is survived once: the program and the points are built
 * again when the browser gives it back. A second loss gives up (`onFail`), and
 * the page shows the still image.
 */
import type { Rect } from "./choreography";
import { STRIDE } from "./forms";

export type Rgb = readonly [number, number, number];

/** The colours of the theme (beam, beam-2, beam-3), and how points mix: added on dark, laid over on light. */
export type Look = { colors: readonly [Rgb, Rgb, Rgb]; additive: boolean };

export type Frame = {
  /** Where the form's box goes, in CSS pixels of the viewport. */
  rect: Rect;
  /** From the first point set (0) to the second (1). */
  mix: number;
  /** Seconds, for what moves by itself. */
  time: number;
  /** Turns around the vertical and the horizontal axes, in radians. */
  yaw: number;
  pitch: number;
  /** The pointer, in CSS pixels; `strength` 0 when it is away. */
  pointer: { x: number; y: number; strength: number };
  /** 0 to 1: how hard a fast scroll shakes the points. */
  agitation: number;
  /** Where the band of light is, 0 at the top of the form, 1 at the bottom. */
  sweep: number;
  /** Where the points fade, behind text: the reading zones, in CSS pixels. */
  zones: readonly Rect[];
  /** 0 to 1, for coming in and going out. */
  opacity: number;
};

export type Renderer = {
  /** The two point sets to blend, as `formPoints` gives them, of the same length. */
  setPoints(a: Float32Array, b: Float32Array): void;
  setLook(look: Look): void;
  /** The canvas's size in CSS pixels, and how many device pixels each one is. */
  resize(width: number, height: number, ratio: number): void;
  draw(frame: Frame): void;
  destroy(): void;
};

export const MAX_ZONES = 6;
/** Where an unused reading zone goes: far from anything that is drawn. */
const NOWHERE = -1e5;

const VERTEX = `
attribute vec4 aFrom;
attribute vec4 aTo;
attribute float aSeed;
uniform vec2 uView;
uniform vec4 uRect;
uniform float uMix, uTime, uYaw, uPitch, uAgitation, uSweep, uRatio, uOpacity, uLight;
uniform vec3 uPointer;
uniform vec4 uZones[${MAX_ZONES}];
uniform vec3 uC1, uC2, uC3;
varying vec4 vColor;

float inside(vec4 z, vec2 s) {
  float m = 28.0;
  return smoothstep(z.x - m, z.x, s.x) * (1.0 - smoothstep(z.z, z.z + m, s.x))
       * smoothstep(z.y - m, z.y, s.y) * (1.0 - smoothstep(z.w, z.w + m, s.y));
}

void main() {
  vec4 p = mix(aFrom, aTo, uMix);
  vec3 q = p.xyz;
  float ph = aSeed * 6.2831853;
  q += 0.012 * vec3(sin(uTime * 0.7 + ph * 3.0), cos(uTime * 0.9 + ph * 5.0), sin(uTime * 0.5 + ph * 7.0));
  q += uAgitation * 0.07 * vec3(sin(ph * 11.0 + uTime * 9.0), cos(ph * 13.0 + uTime * 8.0), sin(ph * 17.0 + uTime * 7.0));
  float cy = cos(uYaw), sy = sin(uYaw), cp = cos(uPitch), sp = sin(uPitch);
  q = vec3(cy * q.x + sy * q.z, q.y, -sy * q.x + cy * q.z);
  q = vec3(q.x, cp * q.y - sp * q.z, sp * q.y + cp * q.z);
  float f = 1.0 / (1.0 - q.z * 0.18);
  vec2 s = uRect.xy + vec2(q.x, -q.y) * f * uRect.zw;
  vec2 d = s - uPointer.xy;
  float r = max(length(d), 0.001);
  s += d / r * uPointer.z * 42.0 * (1.0 - smoothstep(0.0, 120.0, r));
  float fade = 1.0;
  for (int i = 0; i < ${MAX_ZONES}; i++) fade *= 1.0 - inside(uZones[i], s);
  float top = 0.5 - q.y * 0.5;
  float band = 1.0 - smoothstep(0.0, 0.06, abs(top - uSweep));
  float depth = clamp(q.z * 0.5 + 0.5, 0.0, 1.0);
  float twinkle = 0.78 + 0.22 * sin(uTime * (1.3 + aSeed * 2.7) + aSeed * 40.0);
  float accent = step(1.0, p.w);
  float glow = p.w - accent;
  vec3 tint = accent > 0.5 || aSeed > 0.94 ? uC3 : mix(uC2, uC1, smoothstep(0.1, 0.9, top));
  float alpha = (glow * (0.5 + 0.5 * depth) * twinkle + band * 0.3) * fade * uOpacity * (1.0 + 0.35 * uLight);
  vColor = vec4(tint, clamp(alpha, 0.0, 1.0));
  gl_PointSize = uRatio * (1.4 + 2.2 * aSeed * aSeed) * (0.75 + 0.5 * depth) * (1.0 + 0.3 * band) * f;
  gl_Position = vec4(s.x / uView.x * 2.0 - 1.0, 1.0 - s.y / uView.y * 2.0, 0.0, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
varying vec4 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = vColor.a * (1.0 - smoothstep(0.18, 0.5, d));
  gl_FragColor = vec4(vColor.rgb * a, a);
}`;

const UNIFORMS = [
  "uView", "uRect", "uMix", "uTime", "uYaw", "uPitch", "uAgitation", "uSweep", "uRatio", "uOpacity", "uLight",
  "uPointer", "uZones", "uC1", "uC2", "uC3",
] as const;
type Uniform = (typeof UNIFORMS)[number];

type Built = {
  program: WebGLProgram;
  buffers: { from: WebGLBuffer; to: WebGLBuffer; seed: WebGLBuffer };
  at: Record<Uniform, WebGLUniformLocation | null>;
};

/** A seed per point, the same on every load: what tints it and sets its size and phase. */
function seeds(count: number): Float32Array {
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const v = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    out[i] = v - Math.floor(v);
  }
  return out;
}

function compile(gl: WebGLRenderingContext): Built | null {
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vertex = shader(gl.VERTEX_SHADER, VERTEX);
  const fragment = shader(gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, "aFrom");
  gl.bindAttribLocation(program, 1, "aTo");
  gl.bindAttribLocation(program, 2, "aSeed");
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  const [from, to, seed] = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()];
  if (!from || !to || !seed) return null;
  const at = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as Built["at"];
  return { program, buffers: { from, to, seed }, at };
}

/**
 * A renderer on `canvas`, or `null` when the browser gives no WebGL (or the
 * program does not build): the caller keeps the still image.
 */
export function createRenderer(canvas: HTMLCanvasElement, { onFail }: { onFail: () => void }): Renderer | null {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    powerPreference: "low-power",
  }) as WebGLRenderingContext | null;
  if (!gl || gl.isContextLost()) return null;

  let built = compile(gl);
  if (!built) return null;

  let points: [Float32Array, Float32Array] | null = null;
  let count = 0;
  let look: Look = { colors: [[1, 1, 1], [1, 1, 1], [1, 1, 1]], additive: true };
  let size = { width: 1, height: 1, ratio: 1 };
  let lost = false;
  let losses = 0;
  const zones = new Float32Array(MAX_ZONES * 4);
  let failed = false;

  const upload = () => {
    if (!built || !points) return;
    const { from, to, seed } = built.buffers;
    gl.bindBuffer(gl.ARRAY_BUFFER, from);
    gl.bufferData(gl.ARRAY_BUFFER, points[0], gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, to);
    gl.bufferData(gl.ARRAY_BUFFER, points[1], gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, seed);
    gl.bufferData(gl.ARRAY_BUFFER, seeds(count), gl.STATIC_DRAW);
  };

  const onLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    built = null;
    losses += 1;
    if (losses >= 2 && !failed) {
      failed = true;
      onFail();
    }
  };
  const onRestored = () => {
    if (failed) return;
    built = compile(gl);
    if (!built) {
      failed = true;
      onFail();
      return;
    }
    lost = false;
    upload();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  return {
    setPoints(a, b) {
      const fresh = count !== a.length / STRIDE;
      count = a.length / STRIDE;
      if (fresh || !points) {
        points = [a, b];
        if (!lost) upload();
        return;
      }
      points = [a, b];
      if (lost || !built) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, built.buffers.from);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, a);
      gl.bindBuffer(gl.ARRAY_BUFFER, built.buffers.to);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, b);
    },
    setLook(next) {
      look = next;
    },
    resize(width, height, ratio) {
      size = { width, height, ratio };
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
    },
    draw(frame) {
      if (lost || !built || !points || count === 0) return;
      const { program, buffers, at } = built;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (frame.opacity <= 0) return;
      gl.useProgram(program);
      gl.enable(gl.BLEND);
      if (look.additive) gl.blendFunc(gl.ONE, gl.ONE);
      else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const attribute = (index: number, buffer: WebGLBuffer, components: number) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(index);
        gl.vertexAttribPointer(index, components, gl.FLOAT, false, 0, 0);
      };
      attribute(0, buffers.from, STRIDE);
      attribute(1, buffers.to, STRIDE);
      attribute(2, buffers.seed, 1);
      const { rect } = frame;
      gl.uniform2f(at.uView, size.width, size.height);
      gl.uniform4f(at.uRect, rect.x + rect.width / 2, rect.y + rect.height / 2, rect.width / 2, rect.height / 2);
      gl.uniform1f(at.uMix, frame.mix);
      gl.uniform1f(at.uTime, frame.time);
      gl.uniform1f(at.uYaw, frame.yaw);
      gl.uniform1f(at.uPitch, frame.pitch);
      gl.uniform1f(at.uAgitation, frame.agitation);
      gl.uniform1f(at.uSweep, frame.sweep);
      gl.uniform1f(at.uRatio, size.ratio);
      gl.uniform1f(at.uOpacity, frame.opacity);
      gl.uniform1f(at.uLight, look.additive ? 0 : 1);
      gl.uniform3f(at.uPointer, frame.pointer.x, frame.pointer.y, frame.pointer.strength);
      zones.fill(NOWHERE);
      frame.zones.slice(0, MAX_ZONES).forEach((z, i) => zones.set([z.x, z.y, z.x + z.width, z.y + z.height], i * 4));
      gl.uniform4fv(at.uZones, zones);
      gl.uniform3fv(at.uC1, look.colors[0]);
      gl.uniform3fv(at.uC2, look.colors[1]);
      gl.uniform3fv(at.uC3, look.colors[2]);
      gl.drawArrays(gl.POINTS, 0, count);
    },
    destroy() {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      if (built && !lost) {
        gl.deleteBuffer(built.buffers.from);
        gl.deleteBuffer(built.buffers.to);
        gl.deleteBuffer(built.buffers.seed);
        gl.deleteProgram(built.program);
      }
      built = null;
      points = null;
    },
  };
}
