// @vitest-environment jsdom
import { readFileSync, readdirSync } from "node:fs";
import { act, StrictMode, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ICON_PATHS } from "@/lib/n1/icons";
import { Accordion } from "./accordion";
import { Button, IconButton } from "./button";
import { ChipGroup } from "./chip";
import { Dialog } from "./dialog";
import { Field } from "./field";
import { Icon } from "./icon";
import { Kicker } from "./kicker";
import { copyText, notify, NoticeOutlet } from "./notice";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;
const html = document.documentElement;

const render = (node: ReactNode) => act(() => root.render(node));
const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const press = (el: Element, key: string, init: KeyboardEventInit = {}) =>
  act(() => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));
  });
const click = (el: Element) =>
  act(() => {
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });

beforeEach(() => {
  container = document.createElement("div");
  container.className = "n1-root";
  document.body.append(container);
  root = createRoot(container);
  for (const name of html.getAttributeNames()) html.removeAttribute(name);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Icon", () => {
  it("has the 47 icons of the prototype, each a decorative stroke", () => {
    expect(Object.keys(ICON_PATHS)).toHaveLength(47);
    render(<Icon name="ne" />);
    const svg = $("svg");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("stroke")).toBe("currentColor");
    expect(svg.querySelector("path")?.getAttribute("d")).toBe(ICON_PATHS.ne);
  });
});

describe("buttons", () => {
  it("are real buttons named by their words, and the round one by its label", () => {
    render(
      <>
        <Button variant="primary" icon="ne">
          Ver projetos
        </Button>
        <IconButton icon="close" label="Fechar" pressed={false} />
      </>,
    );
    const [words, round] = $$("button");
    expect(words.getAttribute("type")).toBe("button");
    expect(words.textContent).toBe("Ver projetos");
    expect(round.getAttribute("aria-label")).toBe("Fechar");
    expect(round.getAttribute("aria-pressed")).toBe("false");
  });

  it("carry no visible string of their own: every word comes through props", () => {
    const dir = "src/components/n1/kit";
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".tsx") && !name.endsWith(".test.tsx"))) {
      const source = readFileSync(`${dir}/${file}`, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      // Text between tags, other than expressions and whitespace (`=>` and `->` are not tags).
      expect(source.match(/(?<![=-])>\s*[A-Za-zÀ-ú][^<>{}=;()]*</g) ?? [], file).toEqual([]);
    }
  });

  it("stop listening to the system's reduced motion: n1.css is the only switch", () => {
    const dir = "src/components/n1";
    const css = (readdirSync(dir, { recursive: true }) as string[]).filter((file) => file.endsWith(".css"));
    for (const file of css) expect(readFileSync(`${dir}/${file}`, "utf8"), file).not.toMatch(/prefers-reduced-motion/);
  });
});

/** The rules of a CSS file for one selector, inside a media query or not. */
function rulesFor(file: string, selector: string, media?: string): string[] {
  const css = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const scope = media ? css.split(`@media ${media}`).slice(1).map((part) => part.slice(0, part.indexOf("\n}"))) : [css];
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return scope.flatMap((part) => [...part.matchAll(new RegExp(`(?:^|[}\\s])${escaped}\\s*\\{([^}]*)\\}`, "g"))].map((m) => m[1]!));
}

describe("Kicker", () => {
  it("is text, never a control", () => {
    render(<Kicker>Trajetória</Kicker>);
    expect($("p").textContent).toBe("Trajetória");
    expect(document.querySelector("button, a")).toBeNull();
  });

  it("at phone widths, has the prototype's spacing itself: no section sets it again", () => {
    const phone = rulesFor("src/components/n1/kit/kit.module.css", ".kicker", "(max-width: 760px)").join(";");
    expect(phone).toMatch(/margin-bottom: 19px/);
    expect(phone).toMatch(/letter-spacing: 0\.065em/);
    for (const file of ["src/components/n1/sections/garage/garage.module.css", "src/components/n1/sections/flight/flight.module.css"]) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/0\.065em/);
    }
  });
});

describe("ChipGroup", () => {
  function Case({ onChange }: { onChange?: (value: string) => void }) {
    const [value, setValue] = useState<"career" | "consulting" | "personal">("career");
    return (
      <ChipGroup
        label="Filtrar a trajetória"
        value={value}
        onChange={(next) => {
          onChange?.(next);
          setValue(next);
        }}
        options={[
          { value: "career", label: "Carreira", count: 7 },
          { value: "consulting", label: "Consultoria", count: 4 },
          { value: "personal", label: "Autorais", count: 3 },
        ]}
      />
    );
  }

  it("is a named group of toggles with exactly one pressed", () => {
    render(<Case />);
    expect($("[role=group]").getAttribute("aria-label")).toBe("Filtrar a trajetória");
    expect($$("button").map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
    expect($$("button")[0].textContent).toBe("Carreira7");
  });

  it("moves the choice, and pressing the chosen one changes nothing", () => {
    const onChange = vi.fn();
    render(<Case onChange={onChange} />);
    click($$("button")[1]);
    expect($$("button").map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "true", "false"]);
    click($$("button")[1]);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("consulting");
  });
});

describe("Accordion", () => {
  it("is a details element: closed by default, its summary first, its content inside", () => {
    render(
      <Accordion summary="GET /v1/contacts">
        <p>Lista os contatos.</p>
      </Accordion>,
    );
    const details = $<HTMLDetailsElement>("details");
    expect(details.open).toBe(false);
    expect(details.firstElementChild?.tagName).toBe("SUMMARY");
    expect(details.querySelector("summary")?.textContent).toBe("GET /v1/contacts");
    expect(details.querySelector("p")?.textContent).toBe("Lista os contatos.");
  });

  it("opens at first when asked, tells when it toggles, and groups by name", () => {
    const onToggle = vi.fn();
    render(
      <>
        <Accordion summary="A" name="routes" open onToggle={onToggle}>
          a
        </Accordion>
        <Accordion summary="B" name="routes">
          b
        </Accordion>
      </>,
    );
    const [first, second] = $$("details") as HTMLDetailsElement[];
    expect(first.open).toBe(true);
    expect(second.getAttribute("name")).toBe("routes");
    act(() => {
      first.open = false;
      first.dispatchEvent(new Event("toggle"));
    });
    expect(onToggle).toHaveBeenLastCalledWith(false);
  });

  it("opened, turns its plus into a cross, or into a minus when asked (the prototype's stack)", () => {
    render(
      <>
        <Accordion summary="A">a</Accordion>
        <Accordion summary="B" openIcon="minus">
          b
        </Accordion>
      </>,
    );
    const [cross, minus] = $$("details");
    expect(cross.className).not.toMatch(/minus/);
    expect(minus.className).toMatch(/minus/);
    const kit = "src/components/n1/kit/kit.module.css";
    expect(rulesFor(kit, '.accordion[open] > .summary [data-icon="plus"]').join()).toMatch(/transform: rotate\(45deg\)/);
    const open = rulesFor(kit, '.minus[open] > .summary [data-icon="plus"]').join();
    expect(open).toMatch(/transform: none/);
    expect(open).toMatch(/clip-path: inset\(46% 0\)/);
    // The stack only colours it: the shape is the kit's.
    expect(readFileSync("src/components/n1/sections/flight/flight.module.css", "utf8")).not.toMatch(/clip-path: inset\(46%/);
  });
});

describe("Field", () => {
  it("ties the label, the hint and the error to the field", () => {
    render(<Field label="Seu e-mail" hint="Só para responder." error="Falta o @." type="email" name="email" />);
    const input = $<HTMLInputElement>("input");
    expect($(`label[for="${input.id}"]`).textContent).toBe("Seu e-mail");
    expect(input.type).toBe("email");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const described = input.getAttribute("aria-describedby")!.split(" ").map((id) => document.getElementById(id)?.textContent);
    expect(described).toEqual(["Só para responder.", "Falta o @."]);
  });

  it("is a text area when multiline, valid by default, and only marked when the error is the form's", () => {
    render(
      <>
        <Field label="Mensagem" multiline rows={4} />
        <Field label="Nome" invalid />
      </>,
    );
    const area = $<HTMLTextAreaElement>("textarea");
    expect(area.rows).toBe(4);
    expect(area.hasAttribute("aria-invalid")).toBe(false);
    expect(area.hasAttribute("aria-describedby")).toBe(false);
    expect($("input").getAttribute("aria-invalid")).toBe("true");
  });
});

describe("Dialog", () => {
  /* jsdom has no showModal/close; this is their contract, without the top layer. */
  beforeEach(() => {
    const proto = HTMLDialogElement.prototype;
    proto.showModal = function () {
      this.open = true;
      this.querySelector<HTMLElement>("button")?.focus();
    };
    proto.close = function () {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
  });

  let opened = false;
  function Case({ children }: { children?: ReactNode }) {
    const [open, setOpen] = useState(false);
    opened = open;
    return (
      <>
        <button id="opener" onClick={() => setOpen(true)}>
          abrir
        </button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Mensagem" kicker="Contato" closeLabel="Fechar">
          <input id="first" />
          <a id="section" href="#career">
            Trajetória
          </a>
          <a id="away" href="https://example.com" target="_blank">
            fora
          </a>
          {children}
        </Dialog>
      </>
    );
  }

  function openIt() {
    const opener = $("#opener");
    opener.focus();
    click(opener);
    expect(opened).toBe(true);
    return opener;
  }

  it("is named by its title, holds the page still, and gives the focus back when it closes", () => {
    render(<Case />);
    const opener = openIt();
    const dialog = $<HTMLDialogElement>("dialog");
    expect(dialog.open).toBe(true);
    expect(document.getElementById(dialog.getAttribute("aria-labelledby")!)?.textContent).toBe("Mensagem");
    expect(dialog.querySelector("p")?.textContent).toBe("Contato");
    expect(html.hasAttribute("data-n1-modal")).toBe(true);

    click($("[aria-label=Fechar]"));
    expect(opened).toBe(false);
    expect(dialog.open).toBe(false);
    expect(html.hasAttribute("data-n1-modal")).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it("closes with Esc, and with a click outside, never with one inside", () => {
    render(<Case />);
    openIt();
    const dialog = $<HTMLDialogElement>("dialog");
    act(() => {
      dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    });
    expect(opened).toBe(false);

    openIt();
    click($("#first"));
    expect(opened).toBe(true);
    click(dialog);
    expect(opened).toBe(false);
  });

  it("does not close when a selection made inside is released outside", () => {
    render(<Case />);
    openIt();
    const dialog = $<HTMLDialogElement>("dialog");
    act(() => {
      $("#first").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      dialog.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(opened).toBe(true);
  });

  it("keeps Tab inside, both ways", () => {
    render(<Case />);
    openIt();
    const close = $("[aria-label=Fechar]");
    const last = $("#away");
    last.focus();
    press(last, "Tab");
    expect(document.activeElement).toBe(close);
    press(close, "Tab", { shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it("closes when a link inside leads to a section, and leaves the focus to the link's destination", () => {
    render(<Case />);
    openIt();
    click($("#section"));
    expect(opened).toBe(false);
    expect(document.activeElement).not.toBe($("#opener"));

    openIt();
    click($("#away"));
    expect(opened).toBe(true);
  });

  it("lets a link inside run its own handler, though the page's work runs between the two phases of the click", () => {
    // Browsers fire `close` later, and run the page's microtasks between the
    // capture and the bubbling of a real click: `flushSync` stands for them.
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      setTimeout(() => this.dispatchEvent(new Event("close")));
    };
    const followed = vi.fn((event: ReactMouseEvent) => event.preventDefault());
    render(
      <Case>
        <a id="client" href="#talk" onClick={followed}>
          Talk+
        </a>
      </Case>,
    );
    openIt();
    const link = $("#client");
    link.addEventListener("click", () => flushSync(() => {}), { capture: true });
    click(link);
    expect(followed).toHaveBeenCalledTimes(1);
    expect(followed.mock.calls[0]![0].defaultPrevented).toBe(true);
    expect(opened).toBe(false);
    expect($<HTMLDialogElement>("dialog").open).toBe(false);
    expect(document.activeElement).not.toBe($("#opener"));
  });

  it("fades out, then closes; with reduced motion it closes at once", async () => {
    let finish: () => void = () => {};
    const animate = vi.fn(() => ({
      finished: new Promise<void>((resolve) => {
        finish = resolve;
      }),
      cancel: vi.fn(),
    }));
    (HTMLElement.prototype as unknown as { animate: unknown }).animate = animate;
    render(<Case />);
    openIt();
    const dialog = $<HTMLDialogElement>("dialog");
    click($("[aria-label=Fechar]"));
    expect(animate).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(true);
    expect(dialog.hasAttribute("data-closing")).toBe(true);
    await act(async () => finish());
    expect(dialog.open).toBe(false);
    expect(html.hasAttribute("data-n1-modal")).toBe(false);

    html.setAttribute("data-motion", "reduce");
    openIt();
    click($("[aria-label=Fechar]"));
    expect(animate).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(false);
    delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate;
  });

  it("lets go of the page when it leaves with the window open", () => {
    render(<Case />);
    openIt();
    act(() => root.render(<div />));
    expect(html.hasAttribute("data-n1-modal")).toBe(false);
  });

  /* A window downloaded after the click mounts open; React's development mode
     then unmounts and mounts it again, and it must still hold the page and close. */
  it("mounted open under StrictMode, holds the page still and closes with its button and with Esc", () => {
    function Mounted() {
      const [open, setOpen] = useState(true);
      opened = open;
      return (
        <Dialog open={open} onClose={() => setOpen(false)} title="Mensagem" closeLabel="Fechar">
          <input id="first" />
        </Dialog>
      );
    }
    render(
      <StrictMode>
        <Mounted />
      </StrictMode>,
    );
    const dialog = $<HTMLDialogElement>("dialog");
    expect(dialog.open).toBe(true);
    expect(html.hasAttribute("data-n1-modal")).toBe(true);
    click($("[aria-label=Fechar]"));
    expect(opened).toBe(false);
    expect(dialog.open).toBe(false);
    expect(html.hasAttribute("data-n1-modal")).toBe(false);

    act(() => root.unmount());
    root = createRoot(container);
    render(
      <StrictMode>
        <Mounted />
      </StrictMode>,
    );
    act(() => {
      $("dialog").dispatchEvent(new Event("cancel", { cancelable: true }));
    });
    expect(opened).toBe(false);
    expect($<HTMLDialogElement>("dialog").open).toBe(false);
    expect(html.hasAttribute("data-n1-modal")).toBe(false);
  });

  /* Chrome gives a panel that scrolls (taller than the screen) the focus before what is inside it. */
  it("gives the focus to its close button when the browser gives it to the panel that scrolls", () => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
      const panel = this.firstElementChild as HTMLElement;
      panel.tabIndex = -1;
      panel.focus();
    };
    render(<Case />);
    openIt();
    expect(document.activeElement).toBe($("[aria-label=Fechar]"));
  });
});

describe("notice", () => {
  /* Same contract as above. */
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
  });

  const regions = () => $$("[role=status]");
  const shownText = () => regions().map((region) => region.textContent);

  it("is announced in a live region that was there before it, and goes away by itself", async () => {
    vi.useFakeTimers();
    render(<NoticeOutlet />);
    expect(regions()).toHaveLength(1);
    expect(regions()[0].getAttribute("aria-live")).toBe("polite");
    act(() => notify("Copiado"));
    expect(shownText()).toEqual(["Copiado"]);
    act(() => vi.advanceTimersByTime(2999));
    expect(shownText()).toEqual(["Copiado"]);
    act(() => vi.advanceTimersByTime(1));
    expect(shownText()).toEqual([""]);
  });

  it("shows inside an open window, over it, and back on the page when it closes", () => {
    function Page() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <NoticeOutlet />
          <Dialog open={open} onClose={() => setOpen(false)} title="Mensagem" closeLabel="Fechar">
            <button id="copy" onClick={() => notify("Copiado")}>
              copiar
            </button>
          </Dialog>
        </>
      );
    }
    render(<Page />);
    click($("#copy"));
    const inside = $("dialog [role=status]");
    expect(inside.textContent).toBe("Copiado");
    expect(regions().filter((region) => region.textContent)).toEqual([inside]);
    click($("[aria-label=Fechar]"));
    expect(shownText()).toEqual(["Copiado"]);
    expect($("dialog [role=status]")).toBeNull();
  });

  it("copies and says so; when the browser refuses, shows the value itself, selectable, for longer", async () => {
    vi.useFakeTimers();
    render(<NoticeOutlet />);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await act(async () => {
      expect(await copyText("contact@maarkn.dev", "E-mail copiado")).toBe(true);
    });
    expect(writeText).toHaveBeenCalledWith("contact@maarkn.dev");
    expect(shownText()).toEqual(["E-mail copiado"]);

    writeText.mockRejectedValue(new DOMException("denied", "NotAllowedError"));
    document.execCommand = vi.fn(() => false);
    await act(async () => {
      expect(await copyText("contact@maarkn.dev", "E-mail copiado")).toBe(false);
    });
    const note = $("[role=status] p");
    expect(note.textContent).toBe("contact@maarkn.dev");
    expect(note.hasAttribute("data-value")).toBe(true);
    expect(note.tabIndex).toBe(0);
    act(() => vi.advanceTimersByTime(5000));
    expect(shownText()).toEqual(["contact@maarkn.dev"]);
    // Held while the focus is on it.
    act(() => note.focus());
    act(() => vi.advanceTimersByTime(20000));
    expect(shownText()).toEqual(["contact@maarkn.dev"]);
    act(() => note.blur());
    act(() => vi.advanceTimersByTime(9000));
    expect(shownText()).toEqual([""]);
  });
});
