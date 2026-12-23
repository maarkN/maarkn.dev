// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import pt from "@/dictionaries/pt-BR.json";
import type { ChatError, StreamChatOptions, StreamChatResult } from "@/lib/chat-client";
import { contrast } from "@/lib/contrast";
import { fill } from "@/lib/n1/radio";
import type { TerminalLocale } from "@/lib/terminal/locale";
import { forget } from "./conversation";
import { radioLabels } from "./labels";
import { RadioWindow } from "./radio-window";
import { openRadio } from "./state";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/pt-BR",
  useSearchParams: () => new URLSearchParams(),
}));

const LABELS = { en: radioLabels(en.site.n1.radio), "pt-BR": radioLabels(pt.site.n1.radio as typeof en.site.n1.radio) };
const PT = pt.site.n1.radio;

/** A chat client that answers when the test says so, and records what it was sent. */
type Call = StreamChatOptions & { finish: (result: StreamChatResult) => Promise<void>; token: (text: string) => void };
let calls: Call[];
const stream = vi.fn((options: StreamChatOptions) => {
  let finish!: (result: StreamChatResult) => void;
  const done = new Promise<StreamChatResult>((resolve) => {
    finish = resolve;
    options.signal?.addEventListener("abort", () => resolve({ status: "aborted", text: "" }));
  });
  calls.push({
    ...options,
    finish: async (result) => {
      await act(async () => {
        finish(result);
        await done;
      });
    },
    token: (text) => act(() => options.onToken?.(text, text)),
  });
  return done;
});

let root: Root;
let container: HTMLDivElement;
const $ = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
const $$ = (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)];
const bubbles = () => $$("ol > li").map((item) => item.textContent);
const field = () => $<HTMLInputElement>("input");
const chip = (label: string) => $$("[role=group] button").find((button) => button.textContent === label)!;

let closed: ReturnType<typeof vi.fn<() => void>>;
function Case({ locale }: { locale: TerminalLocale }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button id="opener" onClick={() => setOpen(true)}>
        Rádio
      </button>
      <RadioWindow
        open={open}
        onClose={() => {
          closed();
          setOpen(false);
        }}
        locale={locale}
        labels={LABELS[locale]}
        stream={stream as never}
      />
    </>
  );
}

async function openAt(hour: number, minute = 0, { locale = "pt-BR" as TerminalLocale, random = 0.2 } = {}) {
  vi.setSystemTime(new Date(2026, 11, 18, hour, minute));
  vi.spyOn(Math, "random").mockReturnValue(random);
  await act(async () => root.render(<Case locale={locale} />));
  // The renderer of the answers arrives by `import()`.
  await act(async () => {});
}

/** Typing in the field and sending, as a visitor does. */
async function type(text: string) {
  const input = field();
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    input.form!.requestSubmit();
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  const proto = HTMLDialogElement.prototype;
  proto.showModal = function () {
    this.open = true;
    this.querySelector<HTMLElement>("button")?.focus();
  };
  proto.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
  HTMLFormElement.prototype.requestSubmit ??= function (this: HTMLFormElement) {
    this.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  };
  calls = [];
  stream.mockClear();
  closed = vi.fn<() => void>();
  forget();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  forget();
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe("the greeting", () => {
  it.each([
    [4, 59, "Boa noite"],
    [5, 0, "Bom dia"],
    [11, 59, "Bom dia"],
    [12, 0, "Boa tarde"],
    [17, 59, "Boa tarde"],
    [18, 0, "Boa noite"],
    [0, 30, "Boa noite"],
  ])("at %i:%i the tower says %s", async (hour, minute, greeting) => {
    await openAt(hour, minute);
    expect(bubbles()).toEqual([`Torre de Goiânia${fill(PT.personas.tower.greeting, { greeting })}`]);
    expect(bubbles()[0]).toContain(`${greeting}, aqui é da central de comandos de Goiânia, Brasil.`);
  });

  it("draws the persona at the first opening, and keeps it while the page is open", async () => {
    await openAt(15, 0, { random: 0.7 });
    expect($("b").textContent).toBe("Engenheiro de corrida");
    expect(bubbles()[0]).toContain("Boa tarde, aqui é o engenheiro do box.");
    act(() => root.unmount());
    root = createRoot(container);
    // Opened again later, the conversation is the same one.
    await openAt(19, 0, { random: 0.1 });
    expect($("b").textContent).toBe("Engenheiro de corrida");
    expect(bubbles()).toHaveLength(1);
    expect(bubbles()[0]).toContain("Boa tarde");
  });

  it("speaks English on the English page", async () => {
    await openAt(9, 0, { locale: "en" });
    expect(bubbles()[0]).toContain("Good morning, this is the Goiânia command center, in Brazil.");
    expect($("h2").textContent).toBe("Radio");
  });
});

describe("the name", () => {
  it("is confirmed without a request, and opens the answers after it", async () => {
    await openAt(15);
    await type("Me chamo Ana");
    expect(stream).not.toHaveBeenCalled();
    expect(bubbles().at(-1)).toBe(`Torre de Goiânia${fill(PT.personas.tower.named, { name: "Ana" })}`);
    expect(bubbles().at(-1)).toContain("Certo, Ana, estou aqui para te auxiliar.");
    expect(field().value).toBe("");

    await act(async () => chip("Idiomas").click());
    expect(stream).toHaveBeenCalledTimes(1);
    await calls[0]!.finish({ status: "done", text: PT.topics.languages.answer });
    expect(bubbles().at(-1)).toContain(`Rota confirmada, Ana. ${PT.topics.languages.answer}`);

    // The name is in no request, and in nothing the browser keeps.
    await type("E o Talk+?");
    await calls[1]!.finish({ status: "done", text: PT.topics.talk.answer });
    expect(JSON.stringify(calls.map(({ messages, locale, persona }) => ({ messages, locale, persona })))).not.toContain("Ana");
    expect(calls[1]!.messages).toEqual([
      { role: "user", content: PT.topics.languages.question },
      { role: "assistant", content: PT.topics.languages.answer },
      { role: "user", content: "E o Talk+?" },
    ]);
    expect(calls.map((call) => call.persona)).toEqual(["tower", "tower"]);
    const kept = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie;
    expect(kept).not.toContain("Ana");
  });

  it("takes a hello for a question, not a name", async () => {
    await openAt(15);
    await type("Oi");
    expect(stream).toHaveBeenCalledTimes(1);
    expect(calls[0]!.messages).toEqual([{ role: "user", content: "Oi" }]);
    await calls[0]!.finish({ status: "done", text: PT.fallback });
    // No topic in its words: the tower hears it, and does not confirm a route.
    expect(bubbles().at(-1)).toBe(`Torre de GoiâniaNa escuta. ${PT.fallback}`);
  });

  it("is asked once: after it, a name-like reply is a question", async () => {
    await openAt(15);
    await type("Ana");
    await type("Bia");
    expect(stream).toHaveBeenCalledTimes(1);
    expect(calls[0]!.messages.at(-1)).toEqual({ role: "user", content: "Bia" });
  });

  it("is a reply to the greeting: after a question, a word alone is a question", async () => {
    await openAt(15);
    await act(async () => chip("Resumo").click());
    await calls[0]!.finish({ status: "done", text: PT.topics.overview.answer });
    await type("Ana");
    expect(stream).toHaveBeenCalledTimes(2);
  });
});

describe("the suggestions", () => {
  it("are the eight topics, and wait while an answer arrives", async () => {
    await openAt(15);
    const labels = $$("[role=group] button").map((button) => button.textContent);
    expect(labels).toEqual(["Resumo", "Liderança", "Projetos", "Talk+", "Stack", "Idiomas", "Contato", "Currículo"]);
    expect($("[role=group]").getAttribute("aria-label")).toBe("Temas");

    await act(async () => chip("Stack").click());
    expect($$("[role=group] button").every((button) => button.getAttribute("aria-disabled") === "true")).toBe(true);
    await act(async () => chip("Resumo").click());
    await type("outra pergunta");
    expect(stream).toHaveBeenCalledTimes(1);
    // What was typed stays in the field until it can go.
    expect(field().value).toBe("outra pergunta");

    await calls[0]!.finish({ status: "done", text: PT.topics.stack.answer });
    expect($$("[role=group] button").some((button) => button.hasAttribute("aria-disabled"))).toBe(false);
  });

  it("end their answer with the section, or the CV to download", async () => {
    await openAt(15);
    await act(async () => chip("Idiomas").click());
    // Not before the answer is whole.
    expect($$("ol a")).toHaveLength(0);
    await calls[0]!.finish({ status: "done", text: PT.topics.languages.answer });
    const toSection = $$("ol a").at(-1)!;
    expect(toSection.textContent).toBe("Ver seção");
    expect(toSection.getAttribute("href")).toBe("/pt-BR#about");

    await act(async () => chip("Currículo").click());
    await calls[1]!.finish({ status: "done", text: PT.topics.cv.answer });
    const cv = $$("ol a").at(-1)!;
    expect(cv.textContent).toBe("Baixar currículo");
    expect(cv.getAttribute("href")).toBe("/cv/marco-filho.pdf");
    expect(cv.hasAttribute("download")).toBe(true);

    // A typed question about the same topic is not a suggestion: no link after it.
    await type("onde ele mora?");
    await calls[2]!.finish({ status: "done", text: PT.topics.languages.answer });
    expect($$("ol > li").at(-1)!.querySelector("a")).toBeNull();
  });
});

describe("an answer on its way", () => {
  it("shows what arrived, can be stopped, and keeps what it said", async () => {
    await openAt(15);
    await type("Quem é o Marco?");
    expect($("form button").getAttribute("aria-label")).toBe("Interromper");
    expect(bubbles().at(-1)).toContain("Rota confirmada.");
    vi.advanceTimersByTime(100);
    calls[0]!.token("Marco é engenheiro");
    expect(bubbles().at(-1)).toContain("Rota confirmada. Marco é engenheiro");
    await act(async () => $("form button").click());
    await act(async () => {});
    expect(calls[0]!.signal!.aborted).toBe(true);
    expect(bubbles().at(-1)).toContain("Interrompida aqui.");
    expect($("form button").getAttribute("aria-label")).toBe("Enviar");
  });

  it("is interrupted by Trocar canal, which clears the conversation and the name", async () => {
    await openAt(15);
    await type("Me chamo Ana");
    await type("Quem é o Marco?");
    await act(async () => $<HTMLButtonElement>("ol").previousElementSibling!.querySelector("button")!.click());
    expect(calls[0]!.signal!.aborted).toBe(true);
    expect($("b").textContent).toBe("Engenheiro de corrida");
    expect(bubbles()).toEqual([`Engenheiro de corrida${fill(PT.personas.engineer.greeting, { greeting: "Boa tarde" })}`]);
    // The name went with it: the new persona asks again, and the answer it aborted never shows.
    await calls[0]!.finish({ status: "done", text: "tarde demais" });
    expect(bubbles()).toHaveLength(1);
    await type("Bia");
    expect(bubbles().at(-1)).toContain("Prazer, Bia.");
    await type("Quem é o Marco?");
    expect(calls[1]!.persona).toBe("engineer");
    expect(calls[1]!.messages).toEqual([{ role: "user", content: "Quem é o Marco?" }]);
    expect(bubbles().at(-1)).toContain("Recebido, Bia.");
  });
});

describe("trouble", () => {
  const failure = (error: Partial<ChatError>): StreamChatResult => ({
    status: "error",
    text: "",
    error: Object.assign(new Error("x"), { kind: "http", status: 500, ...error }) as ChatError,
  });

  it("over the limit, says when to come back and where to write, and holds the questions", async () => {
    await openAt(15);
    await type("Quem é o Marco?");
    const retryAt = new Date(2026, 11, 18, 16, 5).getTime();
    await calls[0]!.finish(failure({ kind: "rate_limited", status: 429, rateLimit: { retryAt } }));
    const notice = $("[data-trouble=limit]");
    expect(notice.textContent).toContain(PT.limit.title);
    expect(notice.textContent).toContain("Pode perguntar de novo às 16:05.");
    expect(notice.querySelector("a")!.getAttribute("href")).toBe("mailto:contact@maarkn.dev");
    expect(chip("Resumo").getAttribute("aria-disabled")).toBe("true");
    await type("E a stack?");
    expect(stream).toHaveBeenCalledTimes(1);
    expect(field().value).toBe("E a stack?");

    // At the time it gave, the notice goes and the questions go again.
    await act(async () => vi.advanceTimersByTime(retryAt - Date.now() + 10));
    expect($("[data-trouble]")).toBeNull();
    await type("E a stack?");
    expect(stream).toHaveBeenCalledTimes(2);
  });

  it("out of the air, offers to try again, and asks the same question", async () => {
    await openAt(15);
    await type("Quem é o Marco?");
    await calls[0]!.finish(failure({ kind: "network", status: undefined }));
    expect($("[data-trouble=unavailable]").textContent).toContain(PT.unavailable.title);
    // The failed answer leaves only its notice.
    expect(bubbles().filter((text) => text?.startsWith("Torre"))).toHaveLength(1);
    await act(async () => $<HTMLButtonElement>("[data-trouble] button").click());
    expect(stream).toHaveBeenCalledTimes(2);
    expect(calls[1]!.messages).toEqual([{ role: "user", content: "Quem é o Marco?" }]);
    await calls[1]!.finish({ status: "done", text: "Marco é Tech Lead." });
    expect($("[data-trouble]")).toBeNull();
    expect(bubbles().at(-1)).toContain("Rota confirmada. Marco é Tech Lead.");
  });

  it("cut halfway, keeps what arrived and says so", async () => {
    await openAt(15);
    await type("Quem é o Marco?");
    await calls[0]!.finish({ ...failure({ kind: "stream" }), text: "Marco é" });
    expect(bubbles().at(-1)).toContain("A resposta foi cortada.");
    expect(bubbles().some((text) => text?.includes("Rota confirmada. Marco é"))).toBe(true);
  });
});

describe("the window", () => {
  it("puts the focus in the field, closes with Esc and has the note and the names it needs", async () => {
    await openAt(15);
    expect(document.activeElement).toBe(field());
    expect(field().getAttribute("aria-label")).toBe("Pergunta");
    expect(field().placeholder).toBe("Pergunte sobre o Marco…");
    expect($("ol").getAttribute("aria-label")).toBe("Conversa");
    expect(container.textContent).toContain(PT.foot);
    expect($("dialog").getAttribute("aria-labelledby")).toBe($("h2").id);
    const cancel = new Event("cancel", { cancelable: true });
    await act(async () => $("dialog").dispatchEvent(cancel));
    expect(closed).toHaveBeenCalled();
  });

  it("announces each message once, whole", async () => {
    await openAt(15);
    const live = $("[aria-live=polite]");
    expect(live.textContent).toBe("");
    await act(async () => vi.advanceTimersByTime(100));
    expect(live.textContent).toBe(fill(PT.personas.tower.greeting, { greeting: "Boa tarde" }));
    await type("Quem é o Marco?");
    calls[0]!.token("Marco é");
    await act(async () => vi.advanceTimersByTime(100));
    // Not while it arrives.
    expect(live.textContent).toBe(fill(PT.personas.tower.greeting, { greeting: "Boa tarde" }));
    await calls[0]!.finish({ status: "done", text: "Marco é **Tech Lead**." });
    await act(async () => vi.advanceTimersByTime(100));
    expect(live.textContent).toBe("Rota confirmada. Marco é Tech Lead.");
  });

  it("announces the same words again when a new message says them", async () => {
    await openAt(15);
    await act(async () => vi.advanceTimersByTime(100));
    await type("ele faz malabares?");
    await calls[0]!.finish({ status: "done", text: PT.fallback });
    await act(async () => vi.advanceTimersByTime(100));
    const live = $("[aria-live=polite]");
    const first = live.firstElementChild;
    expect(live.textContent).toBe(`Na escuta. ${PT.fallback}`);
    await type("ele faz malabares?");
    await calls[1]!.finish({ status: "done", text: PT.fallback });
    await act(async () => vi.advanceTimersByTime(100));
    // The same words, in a new node: a reader hears them again.
    expect(live.textContent).toBe(`Na escuta. ${PT.fallback}`);
    expect(live.firstElementChild).not.toBe(first);
    expect(live.children).toHaveLength(1);
  });

  it("does not hold an announcement for the next answer", async () => {
    await openAt(15);
    await act(async () => vi.advanceTimersByTime(100));
    await type("Quem é o Marco?");
    await calls[0]!.finish({ status: "done", text: "Marco é Tech Lead." });
    await type("E a stack?");
    calls[1]!.token("Go");
    await act(async () => vi.advanceTimersByTime(30));
    calls[1]!.token("Go e");
    await act(async () => vi.advanceTimersByTime(60));
    expect($("[aria-live=polite]").textContent).toBe("Rota confirmada. Marco é Tech Lead.");
  });

  it("moves only what arrives after it opens", async () => {
    await openAt(15);
    expect($("ol > li").hasAttribute("data-fresh")).toBe(true);
    act(() => root.unmount());
    root = createRoot(container);
    await openAt(15);
    expect($$("ol > li[data-fresh]")).toHaveLength(0);
    await type("Ana");
    expect($$("ol > li[data-fresh]")).toHaveLength(2);
  });

  it("asks the question the search sent at once, never as a name", async () => {
    openRadio("Ana");
    await openAt(15);
    expect(stream).toHaveBeenCalledTimes(1);
    expect(calls[0]!.messages).toEqual([{ role: "user", content: "Ana" }]);
  });

  it("keeps a phrase the search sends while an answer arrives, and asks it once that answer ends", async () => {
    await openAt(15);
    await type("Quem é o Marco?");
    await act(async () => openRadio("ele faz malabares?"));
    expect(stream).toHaveBeenCalledTimes(1);
    await calls[0]!.finish({ status: "done", text: PT.topics.overview.answer });
    expect(stream).toHaveBeenCalledTimes(2);
    expect(calls[1]!.messages.at(-1)).toEqual({ role: "user", content: "ele faz malabares?" });
  });

  it("over the limit, keeps the phrase the search sends until the limit ends", async () => {
    await openAt(15);
    await type("Quem é o Marco?");
    const retryAt = new Date(2026, 11, 18, 16, 5).getTime();
    await calls[0]!.finish({
      status: "error",
      text: "",
      error: Object.assign(new Error("x"), { kind: "rate_limited", status: 429, rateLimit: { retryAt } }) as ChatError,
    });
    await act(async () => openRadio("ele faz malabares?"));
    expect(stream).toHaveBeenCalledTimes(1);
    expect($("[data-trouble=limit]")).not.toBeNull();
    await act(async () => vi.advanceTimersByTime(retryAt - Date.now() + 10));
    expect(stream).toHaveBeenCalledTimes(2);
    expect(calls[1]!.messages.at(-1)).toEqual({ role: "user", content: "ele faz malabares?" });
  });

  it("asks a question the search sends while it is open, even the same one twice", async () => {
    await openAt(15);
    await act(async () => openRadio("Quem é ele?"));
    expect(stream).toHaveBeenCalledTimes(1);
    await calls[0]!.finish({ status: "done", text: "Marco." });
    await act(async () => openRadio("Quem é ele?"));
    expect(stream).toHaveBeenCalledTimes(2);
  });
});

describe("colours of the Rádio", () => {
  // The literals of radio.module.css, from the prototype, over what they sit on.
  const GRADIENT = ["#22272a", "#101113"];
  it.each([
    ["text on the Rádio's bubble", "#f6f6f2", ["#212429"]],
    ["text on the visitor's bubble", "#f6f6f2", ["#392216"]],
    ["the Rádio's name on its bubble", "#81efdc", ["#212429"]],
    ["the visitor's name on their bubble", "#ff9f68", ["#392216"]],
    ["a stopped answer's note", "#b2b6bd", ["#212429"]],
    ["the note at the foot", "#aaafb5", GRADIENT],
    ["the persona", "#81efdc", GRADIENT],
    ["the suggestions", "#f6f6f2", GRADIENT],
    ["the placeholder", "#b2b6bd", ["#0b0c0f"]],
    ["a link in a notice", "#ff5b1b", GRADIENT],
  ])("%s reads at 4.5:1", (_, ink, grounds) => {
    for (const ground of grounds) expect(contrast(ink, ground)).toBeGreaterThanOrEqual(4.5);
  });
});
