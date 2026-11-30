// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import { ChatError, type StreamChatOptions, type StreamChatResult } from "@/lib/chat-client";
import { chromeLabels } from "@/components/site/labels";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS = chromeLabels(en.site).assistant;

let root: Root;
let container: HTMLDivElement;
const $ = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
const $$ = (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)];
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));
const isOpen = () => container.querySelector("dialog")?.open ?? false;

/** Types in the panel's field, as React hears it. */
function write(text: string) {
  const field = $<HTMLTextAreaElement>("textarea");
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** A stream the test drives: tokens, then an end. */
function fakeStream() {
  const calls: StreamChatOptions[] = [];
  let finish: (result: StreamChatResult) => void = () => {};
  const stream = vi.fn((options: StreamChatOptions) => {
    calls.push(options);
    return new Promise<StreamChatResult>((resolve) => {
      finish = resolve;
      options.signal?.addEventListener("abort", () => resolve({ status: "aborted", text: last }));
    });
  });
  let last = "";
  return {
    stream,
    calls,
    token: (text: string) =>
      act(() => {
        last = text;
        vi.spyOn(performance, "now").mockReturnValue(performance.now() + 1000);
        calls.at(-1)!.onToken?.("", text);
      }),
    end: async (result: StreamChatResult) => {
      await act(async () => finish(result));
      await settle();
    },
  };
}

beforeEach(() => {
  vi.resetModules();
  const proto = HTMLDialogElement.prototype;
  proto.showModal = function () {
    this.open = true;
  };
  proto.close = function () {
    this.open = false;
  };
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

async function panel(fake = fakeStream()) {
  const { AssistantPanel } = await import("./assistant-panel");
  const onClose = vi.fn();
  act(() => root.render(<AssistantPanel open onClose={onClose} locale="en" labels={LABELS} stream={fake.stream} />));
  return { fake, onClose };
}

describe("the assistant's panel", () => {
  it("suggests questions, and the answer arrives as it is written", async () => {
    const { fake } = await panel();
    const suggestions = $$("ul[aria-label='Suggested questions'] button");
    expect(suggestions.map((b) => b.textContent)).toEqual(LABELS.suggestions);

    act(() => suggestions[0]!.click());
    expect(fake.calls[0]!.messages).toEqual([{ role: "user", content: LABELS.suggestions[0] }]);
    expect(container.textContent).toContain(LABELS.thinking);
    fake.token("I built **RAG**");
    expect($("ol li:last-child strong").textContent).toBe("RAG");
    await fake.end({ status: "done", text: "I built **RAG** pipelines." });
    expect($("[role=status]").textContent).toBe("I built **RAG** pipelines.");
    expect($$("ul[aria-label='Suggested questions']")).toHaveLength(0);
  });

  it("can be stopped, and what arrived stays", async () => {
    const { fake } = await panel();
    act(() => $$("ul[aria-label='Suggested questions'] button")[1]!.click());
    fake.token("Yes, to Canada");
    const stop = $$("form button").find((b) => b.textContent === LABELS.stop)!;
    act(() => stop.click());
    await settle();
    expect(container.textContent).toContain("Yes, to Canada");
    expect(container.textContent).toContain(LABELS.stopped);
    expect($$("form button").map((b) => b.textContent)).toContain(LABELS.send);
  });

  it("says when the limit was reached, when to come back, and where to write", async () => {
    const { fake } = await panel();
    act(() => $$("ul[aria-label='Suggested questions'] button")[0]!.click());
    // An hour ahead: the notice lasts until then.
    const retryAt = Date.now() + 3_600_000;
    await fake.end({
      status: "error",
      text: "",
      error: new ChatError("rate_limited", "rate limited", { status: 429, rateLimit: { retryAt } }),
    });
    const notice = $("[data-tone=warn]");
    expect(notice.textContent).toContain(LABELS.limit.title);
    expect(notice.textContent).toContain(new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit" }).format(retryAt));
    expect(notice.querySelector("a")?.getAttribute("href")).toBe("mailto:contact@maarkn.dev");
  });

  it("sends nothing at the limit, by the button or by Enter, until the time it gave", async () => {
    const { fake } = await panel();
    act(() => $$("ul[aria-label='Suggested questions'] button")[0]!.click());
    await fake.end({
      status: "error",
      text: "",
      error: new ChatError("rate_limited", "rate limited", { status: 429, rateLimit: { retryAt: Date.now() + 80 } }),
    });
    write("One more question");
    const send = $$("form button").find((b) => b.textContent === LABELS.send)!;
    expect(send.getAttribute("aria-disabled")).toBe("true");
    act(() => send.click());
    act(() => void $("textarea").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
    expect(fake.calls).toHaveLength(1);
    expect($<HTMLTextAreaElement>("textarea").value).toBe("One more question");

    // The time passes: the notice goes, and the question can be sent.
    await act(() => new Promise((resolve) => setTimeout(resolve, 120)));
    expect(container.querySelector("[data-tone=warn]")).toBeNull();
    expect(send.getAttribute("aria-disabled")).toBeNull();
    act(() => void $("textarea").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
    expect(fake.calls).toHaveLength(2);
    expect(fake.calls[1]!.messages.at(-1)).toEqual({ role: "user", content: "One more question" });
  });

  it("keeps what arrived when the answer breaks, and tries the same question again", async () => {
    const { fake } = await panel();
    act(() => $$("ul[aria-label='Suggested questions'] button")[2]!.click());
    fake.token("Mostly Go and");
    await fake.end({ status: "error", text: "Mostly Go and", error: new ChatError("stream", "boom") });
    const notice = $("[role=alert][data-tone=bad]");
    expect(notice.textContent).toContain(LABELS.cut.title);
    expect(container.textContent).toContain("Mostly Go and");

    act(() => notice.querySelector("button")!.click());
    expect(fake.calls).toHaveLength(2);
    expect(fake.calls[1]!.messages).toEqual([{ role: "user", content: LABELS.suggestions[2] }]);
    await fake.end({ status: "done", text: "Mostly Go and TypeScript." });
    expect($$("ol > li")).toHaveLength(2);
    expect(container.textContent).not.toContain(LABELS.cut.title);
  });

  it("says when it is unavailable, with a way to try again", async () => {
    const { fake } = await panel();
    act(() => $$("ul[aria-label='Suggested questions'] button")[0]!.click());
    await fake.end({ status: "error", text: "", error: new ChatError("http", "502", { status: 502 }) });
    expect($("[role=alert]").textContent).toContain(LABELS.unavailable.title);
  });

  it("asks the question it was opened with, once", async () => {
    const { openAssistant } = await import("./assistant-state");
    openAssistant("quanto custa um app?");
    const { fake } = await panel();
    expect(fake.calls[0]!.messages.at(-1)).toEqual({ role: "user", content: "quanto custa um app?" });
  });
});

describe("the button", () => {
  it("downloads the panel only when it opens", async () => {
    const loaded = vi.fn();
    vi.doMock("./assistant-panel", async (original) => {
      loaded();
      return original();
    });
    const { AssistantButton } = await import("./assistant-button");
    act(() => root.render(<AssistantButton locale="en" labels={LABELS} />));
    await settle();
    await settle();
    expect(loaded).not.toHaveBeenCalled();
    expect(container.querySelector("dialog")).toBeNull();

    act(() => $<HTMLButtonElement>("button[aria-haspopup=dialog]").click());
    await vi.waitFor(async () => {
      await settle();
      expect(isOpen()).toBe(true);
    });
    expect(loaded).toHaveBeenCalledOnce();
    vi.doUnmock("./assistant-panel");
  });

  it("opens with ?ask in the address, and takes it out", async () => {
    window.history.replaceState(null, "", "/en?ask#contact");
    const { AssistantButton } = await import("./assistant-button");
    act(() => root.render(<AssistantButton locale="en" labels={LABELS} />));
    await act(async () => void (await import("./assistant-panel")));
    await settle();
    expect(isOpen()).toBe(true);
    expect(window.location.pathname + window.location.search + window.location.hash).toBe("/en#contact");
    expect(document.activeElement).toBe($("button[aria-haspopup=dialog]"));
  });
});
