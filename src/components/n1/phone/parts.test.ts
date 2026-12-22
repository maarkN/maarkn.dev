// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_LOADERS, demos, keepFieldsStill, passDemo } from "./parts";

function pointer(type: string, target: Element, pointerType: string) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  target.dispatchEvent(event);
}

describe("keepFieldsStill", () => {
  let demo: HTMLElement;
  let field: HTMLInputElement;
  let stop: () => void;

  beforeEach(() => {
    demo = document.createElement("div");
    demo.innerHTML = `<input aria-label="Search" /><button type="button">Go</button>`;
    document.body.append(demo);
    field = demo.querySelector("input")!;
    stop = keepFieldsStill(demo);
  });

  afterEach(() => {
    stop();
    demo.remove();
  });

  it("raises the text of a field a touch focuses, and lets go when it loses the focus", () => {
    pointer("pointerdown", field, "touch");
    expect(field.dataset.typing).toBe("");
    field.focus();
    demo.querySelector("button")!.focus();
    expect(field.dataset.typing).toBeUndefined();
    expect(field.style.blockSize).toBe("");
  });

  it("leaves a field a mouse or a pen focuses as it is", () => {
    pointer("pointerdown", field, "mouse");
    pointer("pointerdown", field, "pen");
    expect(field.dataset.typing).toBeUndefined();
  });

  it("lets go when the touch became a scroll and focused nothing", () => {
    pointer("pointerdown", field, "touch");
    pointer("pointercancel", field, "touch");
    expect(field.dataset.typing).toBeUndefined();
  });

  it("keeps the field raised through the click that focused it, and lets go when it stops", () => {
    pointer("pointerdown", field, "touch");
    field.focus();
    field.click();
    expect(field.dataset.typing).toBe("");
    stop();
    expect(field.dataset.typing).toBeUndefined();
  });
});

describe("passDemo", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks once for a demo that does not come, and says nothing", async () => {
    const notice = await import("@/components/n1/kit/notice");
    const notify = vi.spyOn(notice, "notify");
    const original = DEMO_LOADERS.doctorx;
    const load = vi.fn(() => Promise.reject(new Error("chunk gone")));
    DEMO_LOADERS.doctorx = load;
    try {
      expect(await passDemo("doctorx")).toBeNull();
      expect(await passDemo("doctorx")).toBeNull();
      expect(load).toHaveBeenCalledTimes(1);
      expect(notify).not.toHaveBeenCalled();
    } finally {
      DEMO_LOADERS.doctorx = original;
    }
  });

  it("gives a demo that came, and keeps it", async () => {
    const original = DEMO_LOADERS.dermagenix;
    const Demo = () => null;
    const load = vi.fn(() => Promise.resolve({ default: Demo }));
    DEMO_LOADERS.dermagenix = load;
    try {
      expect(await passDemo("dermagenix")).toBe(Demo);
      expect(await passDemo("dermagenix")).toBe(Demo);
      expect(load).toHaveBeenCalledTimes(1);
      expect(demos.dermagenix).toBe(Demo);
    } finally {
      DEMO_LOADERS.dermagenix = original;
      delete demos.dermagenix;
    }
  });
});
