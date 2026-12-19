/**
 * Casos do Rádio em scripts/e2e-site.mjs (change n1-redesign, grupo 9): o
 * código do Rádio fora da carga da home, as entradas (botão, `/[lang]/chat`,
 * a busca sem resultado), o teclado, o movimento reduzido, a rede fora do ar
 * e o celular.
 *
 * `/api/chat` é respondido aqui (`Fetch.fulfillRequest`), com o mesmo
 * formato do servidor: os casos não gastam o limite de mensagens do
 * endereço, que vale para a máquina toda, nem dependem de chave de modelo.
 */
import { readFileSync } from "node:fs";
import { address, site } from "./e2e-chrome.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dictionary = (locale) =>
  JSON.parse(readFileSync(new URL(`../src/dictionaries/${locale}.json`, import.meta.url), "utf8")).site.n1.radio;
const WORDS = { en: dictionary("en"), "pt-BR": dictionary("pt-BR") };

const $ = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
const FULL = "[data-radio=full]";
const WINDOW = "dialog[open]";
const FIELD = "dialog[open] form input[enterkeyhint=send]";
const OPEN = `!!${$(FIELD)}`;
const CLOSED = `!${$(WINDOW)}`;
const BUBBLES = `[...document.querySelectorAll("dialog[open] ol > li")].map((li) => li.textContent)`;
const focused = `(() => { const el = document.activeElement; return el.tagName + ": " + (el.getAttribute("aria-label") || el.textContent.trim()) })()`;

/** Os scripts de /_next/static/ que a página baixou até agora. */
const SCRIPTS = `[...new Set(performance.getEntriesByType("resource")
  .filter((r) => r.initiatorType === "script" || r.name.endsWith(".js"))
  .map((r) => new URL(r.name).pathname)
  .filter((p) => p.startsWith("/_next/static/")))]`;

/** Responde `/api/chat` com `text`, em pedaços, como o servidor; guarda o corpo de cada pedido. */
async function answerChat(page, text = "Marco is a Tech Lead at Imobitech.") {
  const bodies = [];
  await page.call("Fetch.enable", { patterns: [{ urlPattern: "*/api/chat*" }] });
  const off = page.on("Fetch.requestPaused", ({ requestId, request }) => {
    bodies.push(JSON.parse(request.postData ?? "{}"));
    const events = text
      .split(/(\s+)/)
      .filter(Boolean)
      .map((delta) => `event: chunk\ndata: ${JSON.stringify({ delta })}\n\n`)
      .join("");
    void page.call("Fetch.fulfillRequest", {
      requestId,
      responseCode: 200,
      responseHeaders: [{ name: "Content-Type", value: "text/event-stream; charset=utf-8" }],
      body: Buffer.from(`${events}event: done\ndata: {}\n\n`).toString("base64"),
    });
  });
  return {
    bodies,
    stop: async () => {
      off();
      await page.call("Fetch.disable");
    },
  };
}

/**
 * O botão à vista: o completo, ou, no celular numa página interna, o compacto,
 * que o topo mostra desde a carga.
 */
const SHOWN = `[...document.querySelectorAll("[data-radio]")].find((b) => b.checkVisibility({ opacityProperty: true, visibilityProperty: true }))`;

async function openRadio(page) {
  await page.waitFor(`!!${SHOWN}`, "o botão do Rádio", 5000);
  await page.evaluate(`document.querySelector("[data-e2e=radio]")?.removeAttribute("data-e2e"); ${SHOWN}.setAttribute("data-e2e", "radio")`);
  await page.click("[data-e2e=radio]");
  await page.waitFor(OPEN, "o Rádio abrir", 8000);
  await sleep(350);
}

/* ── fora da carga ─────────────────────────────────────────────────────── */

async function outOfTheLoad(page, t) {
  const chat = await answerChat(page);
  await site(page, "/en");
  await sleep(2500);
  const atLoad = await page.evaluate(SCRIPTS);
  await openRadio(page);
  const opened = await page.evaluate(SCRIPTS);
  const windowChunks = opened.filter((path) => !atLoad.includes(path));
  t.ok(windowChunks.length > 0, "a janela do Rádio só desce ao abrir", windowChunks.join(", "));
  await page.evaluate(`${$(`${WINDOW} [role=group] button`)}.click()`);
  await page.waitFor(`${BUBBLES}.at(-1)?.includes("Imobitech")`, "a primeira resposta", 8000);
  await sleep(300);
  const answered = await page.evaluate(SCRIPTS);
  const rendererChunks = answered.filter((path) => !opened.includes(path));
  t.ok(rendererChunks.length > 0, "e o texto das respostas, com a primeira", rendererChunks.join(", "));
  t.equal(chat.bodies.map((body) => Object.keys(body).sort()), [["locale", "messages", "persona"]], "o pedido leva a conversa, o idioma e a persona, e nada mais");
  await chat.stop();
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── /[lang]/chat ──────────────────────────────────────────────────────── */

async function oldChatPage(page, t, locale) {
  await site(page, `/${locale}/chat`);
  await page.waitFor(OPEN, "o Rádio abrir", 8000);
  t.equal(await page.evaluate("location.pathname + location.search"), `/${locale}`, `/${locale}/chat vira /${locale}, sem o pedido no endereço`);
  t.equal(await page.evaluate(`${$(`${WINDOW} h2`)}.textContent`), WORDS[locale].title, "com o Rádio aberto");
  t.equal(await page.evaluate(focused), `INPUT: ${WORDS[locale].field}`, "e o foco no campo");
  const first = await page.evaluate(`${BUBBLES}[0]`);
  const greetings = Object.values(WORDS[locale].greetings);
  t.ok(greetings.some((greeting) => first.includes(`${greeting},`)), "a persona cumprimenta pela hora", first);
  await page.reload();
  await sleep(1500);
  t.ok(await page.evaluate(CLOSED), "recarregar não abre de novo");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── a busca sem resultado ─────────────────────────────────────────────── */

async function fromSearch(page, t, locale) {
  const chat = await answerChat(page, WORDS[locale].fallback);
  const phrase = locale === "en" ? "does he juggle?" : "ele faz malabares?";
  await site(page, `/${locale}`);
  await page.press("k", { ctrl: true });
  await page.waitFor(`!!${$("dialog[open] [role=option]")}`, "a busca", 8000);
  await page.type(phrase);
  await page.waitFor(`${$("dialog[open] [role=option]")}?.dataset.result === "ask"`, "nada achado: perguntar ao Rádio", 5000);
  await page.press("Enter");
  await page.waitFor(OPEN, "o Rádio abrir", 8000);
  await page.waitFor(`${BUBBLES}.some((text) => text.includes(${JSON.stringify(phrase)}))`, "a pergunta no Rádio", 5000);
  await page.waitFor(`${BUBBLES}.at(-1).includes(${JSON.stringify(WORDS[locale].fallback)})`, "a resposta", 8000);
  t.equal(chat.bodies.at(-1)?.messages.at(-1)?.content, phrase, "a frase chega ao Rádio como foi escrita, como pergunta");
  t.ok(!(await page.evaluate("location.href")).includes(encodeURIComponent(phrase).slice(0, 6)), "e não pelo endereço");
  await chat.stop();
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o teclado ─────────────────────────────────────────────────────────── */

async function keyboard(page, t) {
  const chat = await answerChat(page, WORDS["pt-BR"].topics.languages.answer);
  await site(page, "/pt-BR");
  await page.waitFor(`!!${$(FULL)}`, "o botão do Rádio", 5000);
  await page.evaluate(`${$(FULL)}.focus()`);
  await page.press("Enter");
  await page.waitFor(OPEN, "o Rádio abrir", 8000);
  await sleep(350);
  t.equal(await page.evaluate(focused), `INPUT: ${WORDS["pt-BR"].field}`, "Enter abre o Rádio, com o foco no campo");
  t.equal(await page.evaluate(`${$(FULL)}.getAttribute("aria-expanded")`), "true", "e o botão diz que está aberto");

  await page.type("Me chamo Ana");
  await page.press("Enter");
  await page.waitFor(`${BUBBLES}.at(-1).includes("Ana")`, "o nome confirmado", 3000);
  t.equal(chat.bodies.length, 0, "o nome é confirmado sem pedido");

  // Para as sugestões, voltando: o campo, depois as oito.
  await page.press("Tab", { shift: true });
  t.equal(await page.evaluate(focused), `BUTTON: ${WORDS["pt-BR"].topics.cv.label}`, "Shift+Tab chega às sugestões");
  for (let i = 0; i < 2; i++) await page.press("Tab", { shift: true });
  t.equal(await page.evaluate(focused), `BUTTON: ${WORDS["pt-BR"].topics.languages.label}`, "e anda por elas");
  await page.press("Enter");
  await page.waitFor(`${BUBBLES}.at(-1).includes(${JSON.stringify(WORDS["pt-BR"].topics.languages.answer.slice(0, 30))})`, "a resposta", 8000);
  t.equal(await page.evaluate(focused), `INPUT: ${WORDS["pt-BR"].field}`, "uma sugestão pelo teclado devolve o foco ao campo");
  t.ok((await page.evaluate(`${BUBBLES}.at(-1)`)).includes("Rota confirmada, Ana.") || (await page.evaluate(`${BUBBLES}.at(-1)`)).includes("Recebido, Ana."), "a resposta abre com a confirmação e o nome");
  t.ok(!JSON.stringify(chat.bodies).includes("Ana"), "o nome não vai em pedido nenhum");
  t.ok(
    !(await page.evaluate(`JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie`)).includes("Ana"),
    "nem fica no navegador",
  );
  await page.waitFor(`!!${$(`${WINDOW} ol a[href="/pt-BR#about"]`)}`, "Ver seção", 3000);

  await page.press("Escape");
  await page.waitFor(CLOSED, "Esc fechar", 3000);
  await sleep(250);
  t.equal(await page.evaluate(focused), `BUTTON: ${await page.evaluate(`${$(FULL)}.getAttribute("aria-label")`)}`, "Esc fecha, e o foco volta ao botão");
  await page.press("Enter");
  await page.waitFor(OPEN, "abrir de novo", 5000);
  t.ok((await page.evaluate(`${BUBBLES}.join(" ")`)).includes("Ana"), "a conversa continua onde estava");
  await chat.stop();
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── "Ver seção" ───────────────────────────────────────────────────────── */

/**
 * "Go to section" by a real click and by `Enter`: events of the browser,
 * never `a.click()`. Between the capture and the bubbling of a trusted click
 * the browser runs the page's microtasks, and a window that unmounted its
 * content there would leave the link without its own handler: the browser
 * would follow the bare address, reloading another page, and the focus would
 * be lost.
 */
async function toSection(page, t, { from, by }) {
  const chat = await answerChat(page, WORDS.en.topics.talk.answer);
  await site(page, from);
  await page.evaluate("window.__sameDocument = true");
  await openRadio(page);
  // Talk+, the fourth suggestion.
  await page.click(`${WINDOW} [role=group] button:nth-child(4)`);
  const link = `${WINDOW} ol a[href="/en#talk"]`;
  await page.waitFor(`!!${$(link)}`, "Go to section", 8000);
  if (by === "mouse") await page.click(link);
  else {
    await page.evaluate(`${$(link)}.focus()`);
    await page.press("Enter");
  }
  await page.waitFor(CLOSED, "o Rádio fechar", 3000);
  await page.waitFor(`${address} === "/en#talk"`, "chegar ao Talk+", 8000);
  await page.waitFor(`document.activeElement?.id === "talk-title"`, "o foco no título", 3000).catch(() => {});
  await sleep(400);
  t.ok(await page.evaluate("window.__sameDocument === true"), "sem recarregar o documento");
  t.equal(await page.evaluate("document.activeElement.id"), "talk-title", "o foco no título do Talk+");
  // The next stop after the title, in the order of the document: inside the
  // section when it has one, never back at the top or at the Rádio's button.
  const after = `(() => {
    const title = document.getElementById("talk-title");
    return [...document.querySelectorAll("a[href], :is(button, input, select, textarea):not(:disabled), summary, [tabindex]")]
      .filter((el) => el.tabIndex >= 0 && el.checkVisibility() && !el.closest("[inert]"))
      .find((el) => title.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
  })()`;
  await page.evaluate(`void (window.__next = ${after})`);
  await page.press("Tab");
  t.ok(await page.evaluate("document.activeElement === window.__next"), "e o Tab seguinte continua do título", await page.evaluate(focused));
  t.ok((await page.evaluate("document.querySelectorAll('dialog[open]').length")) === 0, "com o Rádio fechado");
  // The same document: the conversation is there at the next opening.
  const shown = await page.evaluate(
    `[...document.querySelectorAll("[data-radio]")].find((button) => button.checkVisibility({ opacityProperty: true, visibilityProperty: true }))?.dataset.radio`,
  );
  await page.click(`[data-radio=${shown}]`);
  await page.waitFor(OPEN, "o Rádio abrir de novo", 5000);
  t.ok(
    await page.evaluate(`${BUBBLES}.some((text) => text.includes(${JSON.stringify(WORDS.en.topics.talk.answer.slice(0, 30))}))`),
    "e a conversa continua na próxima abertura",
  );
  await chat.stop();
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── movimento reduzido ────────────────────────────────────────────────── */

async function reducedMotion(page, t) {
  const chat = await answerChat(page);
  await site(page, "/en", { motion: "reduce" });
  await openRadio(page);
  await page.evaluate(`${$(`${WINDOW} [role=group] button`)}.click()`);
  await page.waitFor(`${BUBBLES}.at(-1)?.includes("Imobitech")`, "a resposta", 8000);
  const moving = await page.evaluate(
    `[...document.querySelectorAll("dialog[open] *")].flatMap((el) => el.getAnimations()).map((a) => a.animationName ?? a.constructor.name)`,
  );
  t.equal(moving, [], "as mensagens chegam sem animação");
  await chat.stop();
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── sem rede ──────────────────────────────────────────────────────────── */

async function offline(page, t) {
  await site(page, "/en");
  await page.waitFor(`!!${$(FULL)}`, "o botão do Rádio", 5000);
  await page.call("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await page.click(FULL);
  await page.waitFor(`document.querySelectorAll("[role=status], [role=alert]").length > 0 && [...document.querySelectorAll("[role=status], [role=alert]")].some((el) => el.textContent.trim())`, "o aviso", 8000);
  /* O aviso entra subindo (`.notice`, kit.module.css), um quadro depois de
     aparecer: no celular, até chegar ao lugar ele passa sobre o botão, e um
     toque ali é dele. Quem tenta de novo já leu o aviso. */
  await page.waitFor(
    `(() => { const note = document.querySelector("[role=status] > p[data-visible]"); return !!note && note.getAnimations().length === 0; })()`,
    "o aviso no lugar",
    5000,
  );
  t.ok(await page.evaluate(CLOSED), "sem rede, o Rádio não abre e o aviso diz por quê");
  await page.call("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await page.click(FULL);
  const opened = await page.waitFor(OPEN, "o Rádio abrir", 8000).then(() => true, () => false);
  t.ok(opened, "com a rede de volta, o clique seguinte tenta de novo e abre");
  // O erro do pedido que falhou sem rede é esperado; nenhum outro.
  t.equal(page.errors.filter((error) => !/ERR_INTERNET_DISCONNECTED|Failed to (load|fetch)|ChunkLoadError|Loading chunk/i.test(error)), [], "nenhum outro erro no console");
}

/* ── o celular ─────────────────────────────────────────────────────────── */

async function phone(page, t) {
  await page.density(2, { width: 390, height: 844 });
  await site(page, "/pt-BR");
  await openRadio(page);
  const box = await page.evaluate(`(() => {
    const panel = ${$(WINDOW)}.firstElementChild.getBoundingClientRect();
    const field = ${$(FIELD)}.getBoundingClientRect();
    // A largura visível, a de um elemento fixo: com barra de rolagem clássica (macOS com mouse), o lugar
    // dela fica guardado com a janela aberta (n1.css, \`scrollbar-gutter\`) e a janela se centra nos 375 px ao lado.
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;inset:0;visibility:hidden;pointer-events:none";
    document.body.append(probe);
    const visible = probe.getBoundingClientRect().width;
    probe.remove();
    return { left: panel.left, right: visible - panel.right, bottom: innerHeight - panel.bottom, top: panel.top, field: field.bottom <= innerHeight, width: document.documentElement.scrollWidth, visible };
  })()`);
  t.ok(box.bottom >= 14 && box.bottom <= 16, "a janela assenta no pé da tela, a 15 px", JSON.stringify(box));
  t.ok(Math.abs(box.left - box.right) <= 1, "centrada", JSON.stringify(box));
  t.ok(box.top >= 0 && box.field, "inteira à vista, com o campo", JSON.stringify(box));
  t.ok(box.width <= box.visible, "sem rolagem para o lado", `${box.width}`);

  // Numa página interna, antes de rolar, o botão à vista não cobre texto nem link.
  for (const path of ["/pt-BR/career", "/en/projects", "/pt-BR/summary"]) {
    await site(page, path);
    await sleep(400);
    const covered = await page.evaluate(`(() => {
      const shown = [...document.querySelectorAll("[data-radio]")].filter((b) => b.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
      const boxes = shown.map((b) => b.getBoundingClientRect());
      const hits = [];
      for (const el of document.querySelectorAll("#content :is(a, button, h1, h2, p, li, dd, dt)")) {
        if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.bottom < 0 || r.top > innerHeight) continue;
        for (const b of boxes) {
          const x = Math.min(r.right, b.right) - Math.max(r.left, b.left);
          const y = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
          if (x > 1 && y > 1) hits.push(el.tagName + " " + (el.textContent || "").trim().slice(0, 30));
        }
      }
      return { shown: shown.length, hits };
    })()`);
    t.equal(covered.shown, 1, `${path}: um botão do Rádio à vista`);
    t.equal(covered.hits, [], `${path}: antes de rolar, o botão não cobre nada da página`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

export function radioCases() {
  return [
    { name: "n1-rádio:fora da carga", run: outOfTheLoad },
    ...["en", "pt-BR"].flatMap((locale) => [
      { name: `n1-rádio:/${locale}/chat`, run: (page, t) => oldChatPage(page, t, locale) },
      { name: `n1-rádio:busca ${locale}`, run: (page, t) => fromSearch(page, t, locale) },
    ]),
    { name: "n1-rádio:teclado", run: keyboard },
    ...[
      ["/en", "mouse"],
      ["/en", "Enter"],
      ["/en/projects", "mouse"],
      ["/en/projects", "Enter"],
    ].map(([from, by]) => ({ name: `n1-rádio:ver seção de ${from} por ${by}`, run: (page, t) => toSection(page, t, { from, by }) })),
    { name: "n1-rádio:movimento reduzido", run: reducedMotion },
    { name: "n1-rádio:sem rede", run: offline },
    { name: "n1-rádio:celular", run: phone },
  ];
}
