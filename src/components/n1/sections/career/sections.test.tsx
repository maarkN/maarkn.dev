// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContactState } from "@/app/_actions/contact";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { MAIL_SENT_AT_KEY } from "@/lib/contact-cooldown";
import { companySchema, messageSchema, nameSchema } from "@/lib/contact-schema";
import { PLAYLIST_KEY } from "@/lib/n1/playlist";
import { site } from "@/lib/site";
import { CareerExplorer, type ExplorerGroup } from "./career-explorer";
import { MessageWindow } from "./message-window";
import { OverviewWindow } from "./overview-window";
import { PlaylistWindow } from "./playlist-window";

/**
 * What Trajetória, the Playlist, the message window and the Resumo window do
 * once the page answers (group 8 of n1-redesign). The server's HTML is in
 * career.server.test.tsx.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The server action module is a "use server" file; the window gets its transport injected.
vi.mock("@/app/_actions/contact", () => ({ submitContact: vi.fn() }));

let root: Root;
let container: HTMLDivElement;
const render = (node: ReactNode) => act(() => root.render(node));
const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));

function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const submit = async (form: HTMLFormElement) => {
  act(() => void form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  await settle();
};

beforeEach(() => {
  // jsdom has no top layer: this is showModal's and close's contract, as in kit.test.tsx.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  sessionStorage.clear();
  localStorage.clear();
  container = document.createElement("div");
  container.className = "n1-root";
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const words = ptBR.site.n1.career;
const rows = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, index) => (
    <li key={index}>
      {prefix} {index + 1}
    </li>
  ));
const GROUPS: ExplorerGroup[] = [
  { group: "career", count: 9, label: "Carreira", more: words.all.replace("{count}", "9"), items: rows("exp", 9) },
  { group: "consulting", count: 9, label: "Consultoria", more: words.allProjects.replace("{count}", "9"), items: rows("cli", 9) },
  { group: "own", count: 2, label: "Autorais", more: words.allProjects.replace("{count}", "2"), items: rows("own", 2) },
];

describe("Trajetória, once the page answers", () => {
  const explorer = (groups = GROUPS) =>
    render(
      <section id="career">
        <CareerExplorer
          groups={groups}
          labels={{ filters: words.filters, shown: words.shown, less: words.less }}
          head={<h2>{words.title}</h2>}
          cv={<a href={site.cvPath}>{words.cv}</a>}
        />
      </section>,
    );

  it("shows one group, says the change, and opens and closes the whole list", async () => {
    explorer();
    await settle();
    expect($("[class*=layout]").hasAttribute("data-ready")).toBe(true);
    const chips = $$("[role=group] button");
    expect(chips.map(text)).toEqual(["Carreira09 (9)", "Consultoria09 (9)", "Autorais02 (2)"]);
    expect(chips.map((chip) => chip.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
    expect($("[data-current]").getAttribute("data-list")).toBe("career");

    const toggle = $<HTMLButtonElement>("button[aria-controls]");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(text(toggle)).toBe("Ver todas as experiências (9)");
    expect(document.getElementById(toggle.getAttribute("aria-controls")!)).not.toBeNull();

    click(chips[1]!);
    expect($("[data-current]").getAttribute("data-list")).toBe("consulting");
    expect(text($("[role=status]"))).toBe("Consultoria: 9 itens.");
    expect(text($("button[aria-controls]"))).toBe("Ver todos os projetos (9)");

    click($("button[aria-controls]"));
    expect($("button[aria-controls]").getAttribute("aria-expanded")).toBe("true");
    expect(text($("button[aria-controls]"))).toBe(words.less);
    expect($("[data-all]")).not.toBeNull();
    click($("button[aria-controls]"));
    expect($("[data-all]")).toBeNull();
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1)).toBe(document.getElementById("career"));

    // A group of three or fewer has nothing more to show.
    click(chips[2]!);
    expect($("button[aria-controls]")).toBeNull();
  });

  it("has no filters when only one group has items", () => {
    explorer(GROUPS.slice(0, 1));
    expect($("[role=group]")).toBeNull();
  });
});

describe("the message window", () => {
  const send = vi.fn<(state: ContactState, data: FormData) => Promise<ContactState>>();
  const words = en.site.n1.contact;
  const field = (name: string) => $<HTMLInputElement | HTMLTextAreaElement>(`dialog [name="${name}"]`);
  function open() {
    send.mockReset();
    render(<MessageWindow open onClose={() => {}} email={site.email} labels={words} closeLabel="Close" send={send} />);
  }
  function fill() {
    type(field("name"), "Ana");
    type(field("email"), "ana@example.com");
    type(field("message"), "We need an app for our clinic.");
  }

  it("puts each refused field's error on it, and focuses the first in the form's order", async () => {
    open();
    send.mockResolvedValue({ status: "error", errors: { message: "required", email: "invalid" } });
    type(field("name"), "Ana");
    type(field("email"), "ana@");
    await submit($("dialog form"));
    expect(field("email").getAttribute("aria-invalid")).toBe("true");
    expect(field("message").getAttribute("aria-invalid")).toBe("true");
    expect(field("name").getAttribute("aria-invalid")).toBeNull();
    expect(text($("dialog"))).toContain(words.errors.email);
    expect(document.activeElement).toBe(field("email"));
    expect(field("email").value).toBe("ana@");
  });

  it("sends the honeypot and the source, as the CLI's mail, and keeps the one-a-minute limit", async () => {
    open();
    send.mockResolvedValue({ status: "success" });
    fill();
    await submit($("dialog form"));
    expect(Object.fromEntries(send.mock.calls[0]![1])).toEqual({
      name: "Ana",
      email: "ana@example.com",
      company: "",
      message: "We need an app for our clinic.",
      website: "",
      source: "form",
    });
    expect(text($("dialog [role=status]"))).toContain(words.sent.title);
    expect(Number(sessionStorage.getItem(MAIL_SENT_AT_KEY))).toBeGreaterThan(0);

    click([...$$("dialog button")].find((button) => text(button) === words.sent.again)!);
    // The panel that had the focus is gone: the empty form's first field takes it.
    expect(document.activeElement).toBe(field("name"));
    fill();
    await submit($("dialog form"));
    expect(send).toHaveBeenCalledTimes(1);
    expect(text($("dialog [aria-live]"))).toMatch(/^Wait (59|60)s/);
  });

  it("says which fields are required and how long each may be, as the server takes them", () => {
    open();
    expect(["name", "email", "company", "message"].map((name) => field(name).required)).toEqual([true, true, false, true]);
    expect(["name", "email", "company", "message"].map((name) => field(name).maxLength)).toEqual([80, 254, 120, 4000]);
    expect(nameSchema.safeParse("a".repeat(80)).success).toBe(true);
    expect(nameSchema.safeParse("a".repeat(81)).success).toBe(false);
    expect(companySchema.safeParse("a".repeat(121)).success).toBe(false);
    expect(messageSchema.safeParse("a".repeat(4000)).success).toBe(true);
    expect(messageSchema.safeParse("a".repeat(4001)).success).toBe(false);
  });

  it("keeps the text when the message does not go out, with the address and a retry", async () => {
    open();
    send.mockRejectedValueOnce(new Error("offline"));
    fill();
    await submit($("dialog form"));
    const alert = $("dialog [role=alert]");
    expect(text(alert)).toContain(words.failed.title);
    expect(alert.querySelector("a")?.getAttribute("href")).toBe(`mailto:${site.email}`);
    expect(field("message").value).toBe("We need an app for our clinic.");
    expect(document.activeElement).toBe(alert);
  });
});

describe("the Playlist", () => {
  const words = ptBR.site.n1.about.playlist;
  const art = { avif: "a.avif", webp: "a.webp", src: "a.jpg", width: 10, height: 8 };
  const input = (name: string) => $<HTMLInputElement>(`dialog [name="${name}"]`);

  it("has the two tracks, each a toggle", () => {
    render(<PlaylistWindow open onClose={() => {}} labels={words} closeLabel="Fechar" art={art} />);
    const tracks = $$("dialog [role=group] button");
    expect(tracks.map(text)).toEqual([words.electronic, words.rock]);
    expect(tracks.map((track) => track.getAttribute("aria-pressed"))).toEqual(["false", "false"]);
  });

  it("says an empty field and focuses it, adds a song once, and keeps it in this browser", async () => {
    render(<PlaylistWindow open onClose={() => {}} labels={words} closeLabel="Fechar" art={art} />);
    expect(input("title").maxLength).toBe(65);
    await submit($("dialog form"));
    expect(text($("dialog"))).toContain(words.missingSong);
    expect(document.activeElement).toBe(input("title"));

    type(input("title"), "Ação");
    type(input("artist"), "Ánimo Band");
    await submit($("dialog form"));
    expect($$("dialog ul a").map((link) => link.getAttribute("href"))).toEqual([
      "https://open.spotify.com/search/A%C3%A7%C3%A3o%20%C3%81nimo%20Band",
    ]);
    // It opens apart, and says so, as every other link that does.
    expect($<HTMLAnchorElement>("dialog ul a").target).toBe("_blank");
    expect(text($("dialog ul a .sr-only"))).toBe("(Buscar no Spotify, abre em nova aba)");
    expect(JSON.parse(localStorage.getItem(PLAYLIST_KEY)!)).toEqual([{ title: "Ação", artist: "Ánimo Band" }]);

    type(input("title"), "acao");
    type(input("artist"), "ANIMO BAND");
    await submit($("dialog form"));
    expect(text($("dialog p[role=status]"))).toBe(words.duplicate);
    expect($$("dialog ul a")).toHaveLength(1);
  });
});

describe("the Resumo window", () => {
  const words = ptBR.site.n1.overview;
  const labels = { trigger: ptBR.site.n1.chrome.overview, ...words } as never;

  it("has the essentials, the technologies, the CV, the channels and the 1-minute summary", () => {
    render(<OverviewWindow open onClose={() => {}} locale="pt-BR" labels={labels} closeLabel="Fechar" />);
    const dialog = $("dialog");
    expect(text(dialog.querySelector("h2"))).toBe("Marco Filho.");
    expect(text(dialog)).toContain(words.reach);
    expect(text(dialog)).toContain(words.available);
    expect([...dialog.querySelectorAll("dt")].map(text)).toEqual([
      words.leadership.label,
      words.products.label,
      words.stack.label,
      words.languages.label,
    ]);
    expect([...dialog.querySelectorAll("dt a")].map((link) => link.getAttribute("href"))).toEqual([
      "/pt-BR#career",
      "/pt-BR#talk",
      "/pt-BR#stack",
    ]);
    expect(dialog.querySelectorAll("dd svg[data-tech-logo]").length).toBe(9);
    expect(dialog.querySelector(`a[download][href="${site.cvPath}"]`)).not.toBeNull();
    expect(dialog.querySelector(`a[href="mailto:${site.email}"]`)).not.toBeNull();
    const summary = [...dialog.querySelectorAll("a")].find((link) => text(link) === words.summary)!;
    expect(summary.getAttribute("href")).toBe("/pt-BR/summary");
  });
});
