// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContactState } from "@/app/_actions/contact";
import en from "@/dictionaries/en.json";
import { MAIL_SENT_AT_KEY } from "@/lib/contact-cooldown";
import { ContactForm, type ContactFormLabels } from "./contact-form";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The server action module is a "use server" file; the form gets its transport injected.
vi.mock("@/app/_actions/contact", () => ({ submitContact: vi.fn() }));

const t = en.site.home.contact;
const LABELS: ContactFormLabels = {
  form: t.form,
  name: t.name,
  email: t.email,
  company: t.company,
  message: t.message,
  send: t.send,
  sending: t.sending,
  errors: t.errors,
  sent: t.sent,
  failed: t.failed,
  retry: t.retry,
  wait: t.wait,
  dismiss: t.dismiss,
};

let root: Root;
let container: HTMLDivElement;
let send: ReturnType<typeof vi.fn<(state: ContactState, data: FormData) => Promise<ContactState>>>;

const $ = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
const field = (name: string) => $<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`);
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

function type(name: string, text: string) {
  const element = field(name);
  const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(element, text);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function submit() {
  act(() => $("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  await settle();
}

function fill() {
  type("name", "Ana");
  type("email", "ana@example.com");
  type("message", "We need an app for our clinic.");
}

beforeEach(() => {
  sessionStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  send = vi.fn();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<ContactForm labels={LABELS} email="contact@maarkn.dev" send={send} />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("the contact form", () => {
  it("puts each error the server returns on its field, says how to fix it, and focuses the first", async () => {
    send.mockResolvedValue({ status: "error", errors: { message: "required", email: "invalid" } });
    type("name", "Ana");
    type("email", "ana@");
    await submit();
    expect(field("email").getAttribute("aria-invalid")).toBe("true");
    expect(field("message").getAttribute("aria-invalid")).toBe("true");
    expect(field("name").getAttribute("aria-invalid")).toBeNull();
    expect(container.textContent).toContain(t.errors.email);
    expect(container.textContent).toContain(t.errors.message);
    // The first in the order of the form, not of the answer, brought clear of the bars.
    expect(document.activeElement).toBe(field("email"));
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1)).toBe(field("email"));
    expect(vi.mocked(Element.prototype.scrollIntoView)).toHaveBeenLastCalledWith({ block: "nearest" });
    // What was typed stays.
    expect(field("email").value).toBe("ana@");
    // Fixing a field takes its error away.
    type("email", "ana@example.com");
    expect(field("email").getAttribute("aria-invalid")).toBeNull();
  });

  it("sends the same fields as the terminal's mail, and clears the form when it went out", async () => {
    send.mockResolvedValue({ status: "success" });
    fill();
    await submit();
    const data = send.mock.calls[0]![1];
    expect(Object.fromEntries(data)).toEqual({
      name: "Ana",
      email: "ana@example.com",
      company: "",
      message: "We need an app for our clinic.",
      website: "",
      source: "form",
    });
    expect($("[role=status]").textContent).toContain(t.sent.title);
    expect(field("message").value).toBe("");
    expect(Number(sessionStorage.getItem(MAIL_SENT_AT_KEY))).toBeGreaterThan(0);
  });

  it("keeps the limit of one message a minute, shared with the terminal", async () => {
    sessionStorage.setItem(MAIL_SENT_AT_KEY, String(Date.now() - 20_000));
    fill();
    await submit();
    expect(send).not.toHaveBeenCalled();
    expect($("[role=status]").textContent).toMatch(/^Wait (40|41)s before sending another message\.$/);
    expect(field("message").value).toBe("We need an app for our clinic.");
  });

  it("keeps the text when the message does not go out, and offers to try again or to write", async () => {
    send.mockResolvedValueOnce({ status: "error", errors: {}, message: "send_failed" });
    fill();
    await submit();
    const alert = $("[role=alert][data-tone=bad]");
    expect(alert.textContent).toContain(t.failed.title);
    expect(alert.querySelector("a")?.getAttribute("href")).toBe("mailto:contact@maarkn.dev");
    expect(field("message").value).toBe("We need an app for our clinic.");

    send.mockResolvedValueOnce({ status: "success" });
    act(() => alert.querySelector("button")!.click());
    await settle();
    expect(send).toHaveBeenCalledTimes(2);
    expect($("[role=status]").textContent).toContain(t.sent.title);
  });

  it("counts a transport that throws as a failure, not as a crash", async () => {
    send.mockRejectedValue(new Error("offline"));
    fill();
    await submit();
    expect($("[role=alert][data-tone=bad]").textContent).toContain(t.failed.title);
    expect(field("name").value).toBe("Ana");
  });
});
