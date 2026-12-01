import { describe, expect, it, vi } from "vitest";
import { formPoints } from "./forms";
import { createRenderer, type Frame } from "./renderer";

/** A WebGL context that records what is asked of it; shaders compile unless told not to. */
function fakeGl({ compiles = true } = {}) {
  const calls: string[] = [];
  let lost = false;
  const record =
    (name: string, value: unknown = undefined) =>
    () => {
      calls.push(name);
      return value;
    };
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    ARRAY_BUFFER: 5,
    DYNAMIC_DRAW: 6,
    STATIC_DRAW: 7,
    COLOR_BUFFER_BIT: 8,
    BLEND: 9,
    ONE: 10,
    ONE_MINUS_SRC_ALPHA: 11,
    FLOAT: 12,
    POINTS: 13,
    isContextLost: () => lost,
    createShader: record("createShader", {}),
    shaderSource: record("shaderSource"),
    compileShader: record("compileShader"),
    getShaderParameter: () => compiles,
    createProgram: record("createProgram", {}),
    attachShader: record("attachShader"),
    bindAttribLocation: record("bindAttribLocation"),
    linkProgram: record("linkProgram"),
    deleteShader: record("deleteShader"),
    getProgramParameter: () => true,
    createBuffer: record("createBuffer", {}),
    getUniformLocation: () => ({}),
    bindBuffer: record("bindBuffer"),
    bufferData: record("bufferData"),
    bufferSubData: record("bufferSubData"),
    viewport: record("viewport"),
    clearColor: record("clearColor"),
    clear: record("clear"),
    useProgram: record("useProgram"),
    enable: record("enable"),
    blendFunc: record("blendFunc"),
    enableVertexAttribArray: record("enableVertexAttribArray"),
    vertexAttribPointer: record("vertexAttribPointer"),
    uniform1f: record("uniform1f"),
    uniform2f: record("uniform2f"),
    uniform3f: record("uniform3f"),
    uniform4f: record("uniform4f"),
    uniform3fv: record("uniform3fv"),
    uniform4fv: record("uniform4fv"),
    drawArrays: (_mode: number, _first: number, count: number) => calls.push(`drawArrays ${count}`),
    deleteBuffer: record("deleteBuffer"),
    deleteProgram: record("deleteProgram"),
  };
  return { gl, calls, lose: (value: boolean) => (lost = value) };
}

function fakeCanvas(gl: unknown) {
  const listeners = new Map<string, Set<(event: Event) => void>>();
  return {
    width: 0,
    height: 0,
    getContext: vi.fn(() => gl),
    addEventListener: (type: string, fn: (event: Event) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: (event: Event) => void) => listeners.get(type)?.delete(fn),
    fire(type: string) {
      const event = { type, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      for (const fn of listeners.get(type) ?? []) fn(event as unknown as Event);
      return event;
    },
    listening: (type: string) => listeners.get(type)?.size ?? 0,
  };
}

const FRAME: Frame = {
  rect: { x: 100, y: 100, width: 300, height: 300 },
  mix: 0.5,
  time: 1,
  yaw: 0,
  pitch: 0,
  pointer: { x: 0, y: 0, strength: 0 },
  agitation: 0,
  sweep: 0.5,
  zones: [{ x: 0, y: 0, width: 50, height: 50 }],
  opacity: 1,
};
const draws = (calls: string[]) => calls.filter((c) => c.startsWith("drawArrays"));
const as = (canvas: ReturnType<typeof fakeCanvas>) => canvas as unknown as HTMLCanvasElement;

describe("the renderer", () => {
  it("is nothing without WebGL, so the page keeps the still image", () => {
    expect(createRenderer(as(fakeCanvas(null)), { onFail: vi.fn() })).toBeNull();
  });

  it("is nothing when its program does not build", () => {
    const { gl } = fakeGl({ compiles: false });
    expect(createRenderer(as(fakeCanvas(gl)), { onFail: vi.fn() })).toBeNull();
  });

  it("draws every point of the two forms with one program, and asks for no depth, stencil or antialias", () => {
    const { gl, calls } = fakeGl();
    const canvas = fakeCanvas(gl);
    const renderer = createRenderer(as(canvas), { onFail: vi.fn() })!;
    expect(canvas.getContext).toHaveBeenCalledWith("webgl", expect.objectContaining({ depth: false, stencil: false, antialias: false }));
    renderer.resize(800, 600, 2);
    expect([canvas.width, canvas.height]).toEqual([1600, 1200]);
    renderer.setPoints(formPoints("globe", 3200), formPoints("helix", 3200));
    renderer.draw(FRAME);
    expect(draws(calls)).toEqual(["drawArrays 3200"]);
    expect(calls.filter((c) => c === "createProgram")).toHaveLength(1);
  });

  it("swaps the forms in the same buffers, and adds on dark but lays over on light", () => {
    const { gl, calls } = fakeGl();
    const renderer = createRenderer(as(fakeCanvas(gl)), { onFail: vi.fn() })!;
    renderer.setPoints(formPoints("lens", 100), formPoints("globe", 100));
    renderer.setPoints(formPoints("globe", 100), formPoints("helix", 100));
    expect(calls.filter((c) => c === "bufferSubData")).toHaveLength(2);
    const spy = vi.spyOn(gl, "blendFunc");
    renderer.setLook({ colors: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], additive: false });
    renderer.draw(FRAME);
    expect(spy).toHaveBeenLastCalledWith(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    renderer.setLook({ colors: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], additive: true });
    renderer.draw(FRAME);
    expect(spy).toHaveBeenLastCalledWith(gl.ONE, gl.ONE);
  });

  it("clears and draws nothing while it fades to nothing", () => {
    const { gl, calls } = fakeGl();
    const renderer = createRenderer(as(fakeCanvas(gl)), { onFail: vi.fn() })!;
    renderer.setPoints(formPoints("lens", 10), formPoints("lens", 10));
    renderer.draw({ ...FRAME, opacity: 0 });
    expect(calls).toContain("clear");
    expect(draws(calls)).toEqual([]);
  });

  it("survives one loss of the context: it stops, then builds again when the context comes back", () => {
    const { gl, calls } = fakeGl();
    const canvas = fakeCanvas(gl);
    const onFail = vi.fn();
    const renderer = createRenderer(as(canvas), { onFail })!;
    renderer.setPoints(formPoints("knot", 50), formPoints("at", 50));

    const lost = canvas.fire("webglcontextlost");
    expect(lost.defaultPrevented).toBe(true);
    renderer.draw(FRAME);
    expect(draws(calls)).toEqual([]);

    canvas.fire("webglcontextrestored");
    renderer.draw(FRAME);
    expect(draws(calls)).toEqual(["drawArrays 50"]);
    expect(calls.filter((c) => c === "createProgram")).toHaveLength(2);
    expect(onFail).not.toHaveBeenCalled();
  });

  it("gives up at the second loss, once, and draws no more", () => {
    const { gl, calls } = fakeGl();
    const canvas = fakeCanvas(gl);
    const onFail = vi.fn();
    const renderer = createRenderer(as(canvas), { onFail })!;
    renderer.setPoints(formPoints("knot", 50), formPoints("at", 50));
    canvas.fire("webglcontextlost");
    canvas.fire("webglcontextrestored");
    canvas.fire("webglcontextlost");
    canvas.fire("webglcontextrestored");
    canvas.fire("webglcontextlost");
    renderer.draw(FRAME);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(draws(calls)).toEqual([]);
  });

  it("lets go of the canvas when it is destroyed", () => {
    const { gl, calls } = fakeGl();
    const canvas = fakeCanvas(gl);
    const renderer = createRenderer(as(canvas), { onFail: vi.fn() })!;
    renderer.setPoints(formPoints("lens", 10), formPoints("lens", 10));
    renderer.destroy();
    expect(canvas.listening("webglcontextlost")).toBe(0);
    expect(canvas.listening("webglcontextrestored")).toBe(0);
    expect(calls).toContain("deleteProgram");
    renderer.draw(FRAME);
    expect(draws(calls)).toEqual([]);
  });
});
