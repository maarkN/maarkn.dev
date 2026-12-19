// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { keepFieldsStill } from "./parts";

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
