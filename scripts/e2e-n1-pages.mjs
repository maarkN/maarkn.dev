/**
 * Casos das páginas internas no N1 em scripts/e2e-site.mjs (grupo 10 da change
 * n1-redesign): projetos, carreira, resumo, notas, links e os não encontrados.
 *
 *   node scripts/e2e-site.mjs --only n1-páginas:
 *   … --width 390 --height 844
 *
 * O que o servidor manda (filtros, busca, seções, cópia) é de
 * `src/app/[lang]/(site)/pages.test.tsx` e `projects/pages.test.tsx`; aqui fica
 * o que só a página servida mostra: a folha do holograma fora delas (F11), um
 * título e nenhuma rolagem horizontal, a janela da carreira sem passagem de
 * página, os destaques que param e o resumo numa folha A4.
 *
 * `sem holograma` olha todo o CSS que a página tem: o que veio no HTML, em
 * `<style>` (`experimental.inlineCss`, D29), e as folhas que ela baixou
 * depois, numa navegação ou numa pré-busca. Com a junção padrão do
 * Turbopack, um módulo de CSS que o backoffice e o site importam levava a
 * folha do backoffice, holo incluído, a toda página do site (`cssChunking:
 * "graph"`, next.config.ts). Para não passar sem ter lido nada, o caso
 * confere também que o CSS lido tem os tokens do N1.
 */
import { readFileSync } from "node:fs";
import { address, noOverflow, site } from "./e2e-chrome.mjs";

const en = JSON.parse(readFileSync(new URL("../src/dictionaries/en.json", import.meta.url), "utf8"));
const pt = JSON.parse(readFileSync(new URL("../src/dictionaries/pt-BR.json", import.meta.url), "utf8"));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Uma página de cada tipo, nos dois idiomas. */
const PAGES = [
  "/en/projects",
  "/pt-BR/projects?cat=own",
  "/en/projects/remote-harness",
  "/pt-BR/projects/go-v2-fiscal-backend",
  "/en/career",
  "/pt-BR/career/nectar-crm",
  "/pt-BR/summary",
  "/en/blog",
  "/en/blog/shipping-with-three-themes",
  "/pt-BR/links",
];

/** As folhas de estilo que a página baixou até agora (pré-busca incluída). */
const STYLESHEETS = `[...new Set(performance.getEntriesByType("resource")
  .map((r) => new URL(r.name))
  .filter((u) => u.pathname.endsWith(".css"))
  .map((u) => u.pathname))]`;

/** O CSS que veio no HTML: os `<style>` do Next (`data-precedence`) e os de `<noscript>`. */
const INLINE_CSS = `[...document.querySelectorAll("style")].map((s) => s.textContent).join("\\n")`;

/** Uma propriedade que só a folha do holograma declara (holo.module.css). */
const HOLO_MARK = "--bridge:";

/** E uma que só o N1 declara (n1.css): o CSS lido é o da página. */
const N1_MARK = "--face-display:";

/* ── F11: nenhuma página pede a folha do holograma ──────────────────────── */

async function withoutHolo(page, t) {
  for (const path of ["/en", ...PAGES]) {
    await site(page, path);
    // A pré-busca dos links do topo e do rodapé acontece com a página parada.
    await sleep(1500);
    const origin = await page.evaluate("location.origin");
    const inline = await page.evaluate(INLINE_CSS);
    const holo = inline.includes(HOLO_MARK) ? ["<style>"] : [];
    let n1 = inline.includes(N1_MARK);
    for (const sheet of await page.evaluate(STYLESHEETS)) {
      const body = await (await fetch(new URL(sheet, origin))).text();
      if (body.includes(HOLO_MARK)) holo.push(sheet);
      n1 ||= body.includes(N1_MARK);
    }
    t.ok(n1, `${path}: o CSS lido é o do N1`, `${inline.length} caracteres em <style>`);
    t.equal(holo, [], `${path}: nenhuma folha do holograma`);
  }
}

/* ── a página: um título, no lugar certo, sem rolar de lado ─────────────── */

const SHAPE = `({
  titles: document.querySelectorAll("h1").length,
  main: !!document.querySelector("main#content[tabindex='-1']"),
})`;

async function onePage(page, t) {
  for (const path of PAGES) {
    await site(page, path);
    const shape = await page.evaluate(SHAPE);
    t.equal(shape.titles, 1, `${path}: um h1`);
    t.ok(shape.main, `${path}: main#content que recebe o foco`);
    await noOverflow(page, t, path);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/**
 * O não encontrado de projeto, experiência e nota: 404, um título, o caminho
 * para a lista. Um endereço que não é página nenhuma do idioma (o `[...missing]`
 * do site) tem o mesmo topo, o mesmo título e o caminho para o início.
 */
async function lost(page, t) {
  for (const [path, list] of [
    ["/en/projects/nope", "/en/projects"],
    ["/pt-BR/career/nope", "/pt-BR/career"],
    ["/en/blog/nope", "/en/blog"],
    ["/pt-BR/nao-existe/mais-fundo", "/pt-BR"],
    ["/en/nope", "/en"],
  ]) {
    const origin = await page.evaluate("location.origin");
    t.equal((await fetch(`${origin}${path}`)).status, 404, `${path}: responde 404`);
    await page.call("Page.navigate", { url: `${origin}${path}` });
    await page.waitFor(`!!document.querySelector("main#content h1")`, "o título", 8000).catch(() => {});
    await sleep(300);
    const shape = await page.evaluate(SHAPE);
    t.equal(shape.titles, 1, `${path}: um h1`);
    t.ok(shape.main, `${path}: main#content que recebe o foco`);
    t.ok(await page.evaluate(`!!document.querySelector('main a[href="${list}"]')`), `${path}: oferece a lista`);
    const lostTitle = (path.startsWith("/pt-BR") ? pt : en).site.n1.notFound.meta;
    t.ok((await page.evaluate("document.title")).startsWith(lostTitle), `${path}: a aba diz que não achou`, await page.evaluate("document.title"));
    t.equal(await page.evaluate("document.documentElement.lang"), path.startsWith("/pt-BR") ? "pt-BR" : "en", `${path}: no idioma do endereço`);
    t.ok(await page.evaluate(`!!document.querySelector("header a[href='${path.startsWith("/pt-BR") ? "/pt-BR" : "/en"}']")`), `${path}: com o topo do site`);
    await noOverflow(page, t, path);
  }
}

/* ── a janela da carreira ───────────────────────────────────────────────── */

const WINDOW_TITLE = `document.querySelector("dialog[open] h2")?.textContent`;
const opener = (slug) => `#${slug} h3 a`;

/**
 * Abrir, mover e fechar a janela trocam o endereço sem passar por outra página:
 * nenhuma View Transition, a lista parada no lugar, o mesmo documento.
 */
async function careerWindow(page, t, { motion }) {
  await site(page, "/pt-BR/career", {
    motion,
    before: `window.__transitions = 0;
      const start = Document.prototype.startViewTransition;
      if (start) Document.prototype.startViewTransition = function (...args) { window.__transitions++; return start.apply(this, args) };`,
  });
  await page.evaluate(`document.querySelector("#nectar-crm").scrollIntoView({ block: "center", behavior: "instant" }); window.__same = true`);
  await sleep(300);
  const before = await page.evaluate("scrollY");

  await page.click(opener("nectar-crm"));
  await page.waitFor(`${WINDOW_TITLE} === "Nectar CRM"`, "a janela", 8000);
  await sleep(400);
  t.equal(await page.evaluate(address), "/pt-BR/career/nectar-crm", "a janela tem o endereço da experiência");
  const listTitle = `${pt.site.pages.career} · maarkn.dev`;
  t.equal(
    await page.evaluate("document.title"),
    listTitle.replace(pt.site.pages.career, pt.site.meta.experience.replace("{company}", "Nectar CRM")),
    "e a aba, o nome dela",
  );
  t.equal(await page.evaluate("scrollY"), before, "a lista fica onde estava");
  t.equal(
    await page.evaluate(`getComputedStyle(document.querySelector("dialog[open] h2")).color`),
    "rgb(246, 246, 242)",
    "a janela é escura, mesmo aberta de dentro do papel",
  );

  await page.press("ArrowRight");
  await page.waitFor(`${WINDOW_TITLE} === "Sevencred"`, "a mais antiga", 3000).catch(() => {});
  t.equal(await page.evaluate(address), "/pt-BR/career/sevencred", "a seta troca de experiência e de endereço");

  await page.press("Escape");
  await page.waitFor(`!document.querySelector("dialog[open]")`, "a janela fechar", 3000).catch(() => {});
  t.equal(await page.evaluate(address), "/pt-BR/career", "Esc fecha e volta ao endereço da lista");
  t.equal(await page.evaluate("document.title"), listTitle, "e a aba volta a ser a da carreira");
  t.equal(await page.evaluate("scrollY"), before, "com a lista onde estava");
  t.ok(await page.evaluate(`document.activeElement === document.querySelector(${JSON.stringify(opener("nectar-crm"))})`), "e o foco em quem abriu");

  await page.click(opener("nectar-crm"));
  await page.waitFor(`!!document.querySelector("dialog[open] h2")`, "a janela de novo", 8000);
  await page.back();
  await page.waitFor(`!document.querySelector("dialog[open]")`, "a janela fechar", 3000).catch(() => {});
  await sleep(300);
  t.equal(await page.evaluate(address), "/pt-BR/career", "voltar do navegador fecha a janela");
  await page.call("Page.navigateToHistoryEntry", {
    entryId: await page.call("Page.getNavigationHistory").then(({ currentIndex, entries }) => entries[currentIndex + 1].id),
  });
  await page.waitFor(`${WINDOW_TITLE} === "Nectar CRM"`, "avançar reabrir", 3000).catch(() => {});
  t.equal(await page.evaluate(WINDOW_TITLE), "Nectar CRM", "avançar reabre a janela");
  await page.press("Escape");
  await sleep(400);

  t.equal(await page.evaluate("window.__transitions"), 0, "nada disso é uma passagem de página");
  t.ok(await page.evaluate("window.__same === true"), "tudo sem recarregar o documento");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── os destaques ───────────────────────────────────────────────────────── */

const CAROUSEL = "section[aria-roledescription=carousel]";
const HIGHLIGHTS = `document.querySelector(${JSON.stringify(CAROUSEL)})`;

async function highlights(page, t, { motion }) {
  await site(page, "/en/projects", { motion });
  const running = () => page.evaluate(`!!${HIGHLIGHTS}.querySelector("[data-running]")`);
  if (motion === "reduce") {
    t.equal(await running(), false, "com movimento reduzido, os destaques não passam sozinhos");
  } else {
    await page.evaluate(`${HIGHLIGHTS}.scrollIntoView({ block: "center", behavior: "instant" })`);
    await sleep(300);
    t.equal(await running(), true, "à vista, os destaques passam sozinhos");
    await page.click(`${CAROUSEL} [data-rotation]`);
    await sleep(100);
    t.equal(await running(), false, "o botão os pausa");
    t.equal(
      await page.evaluate(`${HIGHLIGHTS}.querySelector("[data-rotation]").textContent.trim()`),
      en.site.n1.pages.projects.highlights.play,
      "e passa a oferecer seguir",
    );
  }
  // Escolher um destaque mostra o dele, e só o dele.
  await page.click(`${CAROUSEL} ul > li:nth-child(2) button`);
  await sleep(200);
  const state = await page.evaluate(`({
    shown: [...${HIGHLIGHTS}.querySelectorAll("[role=group]")].map((s) => !s.hidden),
    pressed: [...${HIGHLIGHTS}.querySelectorAll("ul button")].map((b) => b.getAttribute("aria-pressed")),
  })`);
  t.equal(state.shown.indexOf(true), 1, "o escolhido à vista");
  t.equal(state.shown.filter(Boolean).length, 1, "e só ele");
  t.equal(state.pressed[1], "true", "marcado como escolhido");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** O destaque à vista agora, contado de quadro em quadro: quantas vezes trocou. */
const COUNT_SLIDES = (ms) => `new Promise((resolve) => {
  const slides = [...${HIGHLIGHTS}.querySelectorAll("[role=group]")];
  const now = () => slides.findIndex((s) => !s.hidden);
  let last = now(), changes = 0;
  const end = performance.now() + ${ms};
  const tick = () => {
    const at = now();
    if (at !== last) { changes++; last = at; }
    if (performance.now() < end) requestAnimationFrame(tick); else resolve(changes);
  };
  requestAnimationFrame(tick);
})`;

/**
 * O sistema pede movimento reduzido e o visitante escolheu "Ativar animações"
 * (spec site-motion, "Ativar contra o sistema"): os destaques voltam a passar
 * sozinhos, um a cada 7 s, com a linha correndo no tempo dela. A regra de
 * globals.css que encurta toda animação com movimento reduzido não alcança o N1.
 */
async function highlightsAgainstSystem(page, t) {
  await site(page, "/en/projects", { motion: "reduce", before: `localStorage.setItem("maarkn-motion", "full");` });
  t.equal(await page.evaluate(`document.documentElement.getAttribute("data-motion")`), null, "a escolha do rodapé vence o sistema");
  await page.evaluate(`${HIGHLIGHTS}.scrollIntoView({ block: "center", behavior: "instant" })`);
  await sleep(300);
  t.equal(
    await page.evaluate(`getComputedStyle(${HIGHLIGHTS}.querySelector("[data-running] > span")).animationDuration`),
    "7s",
    "a linha corre os 7 s",
  );
  t.equal(await page.evaluate(COUNT_SLIDES(2000)), 0, "em 2 s, nenhum destaque passa");
  t.equal(await page.evaluate(COUNT_SLIDES(6000)), 1, "e aos 7 s, passa um");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o resumo impresso ──────────────────────────────────────────────────── */

/**
 * O que a impressão pinta, com "Gráficos de fundo" ligado: os fundos do
 * documento e de cada bloco do resumo, e a cor do texto. Escuro é luminância
 * abaixo de 0,5.
 */
const PRINTED = `(() => {
  const rgb = (value) => (value.match(/[\\d.]+/g) ?? []).map(Number);
  const light = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const painted = (value) => { const [, , , a = 1] = rgb(value); return rgb(value).length >= 3 && a > 0; };
  const dark = [];
  for (const el of [document.documentElement, document.body, ...document.querySelectorAll("main, main *")]) {
    const style = getComputedStyle(el);
    if (!el.checkVisibility()) continue;
    if (painted(style.backgroundColor) && light(rgb(style.backgroundColor)) < 0.5) dark.push(el.tagName + "." + el.className + " " + style.backgroundColor);
    if (style.backgroundImage !== "none" && /gradient/.test(style.backgroundImage)) dark.push(el.tagName + "." + el.className + " gradient");
  }
  const ink = [...document.querySelectorAll("main :is(h1, h2, h3, p, li, dt, dd)")]
    .filter((el) => el.checkVisibility() && el.textContent.trim())
    .map((el) => light(rgb(getComputedStyle(el).color)));
  return { dark, inkMax: Math.max(...ink), scheme: getComputedStyle(document.documentElement).colorScheme };
})()`;

async function summaryPrinted(page, t) {
  for (const locale of ["en", "pt-BR"]) {
    await site(page, `/${locale}/summary`);
    for (const printBackground of [false, true]) {
      const { data } = await page.call("Page.printToPDF", {
        paperWidth: 8.27,
        paperHeight: 11.69,
        preferCSSPageSize: true,
        printBackground,
      });
      const pages = (Buffer.from(data, "base64").toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
      t.equal(pages, 1, `${locale}: o resumo cabe numa folha A4${printBackground ? ", com os fundos" : ""}`);
    }
    await page.call("Emulation.setEmulatedMedia", { media: "print" });
    const printed = await page.evaluate(PRINTED);
    await page.call("Emulation.setEmulatedMedia", { media: "" });
    t.equal(printed.dark, [], `${locale}: no papel, nenhum fundo escuro`);
    t.ok(printed.inkMax < 0.2, `${locale}: e o texto é preto`, printed.inkMax);
    t.equal(printed.scheme, "light", `${locale}: num documento claro`);
  }
}

export function n1PageCases() {
  return [
    { name: "n1-páginas:sem holograma", run: withoutHolo },
    { name: "n1-páginas:um título", run: onePage },
    { name: "n1-páginas:não encontrado", run: (page, t) => site(page, "/en").then(() => lost(page, t)) },
    { name: "n1-páginas:janela da carreira", run: (page, t) => careerWindow(page, t, { motion: "no-preference" }) },
    { name: "n1-páginas:janela da carreira · movimento reduzido", run: (page, t) => careerWindow(page, t, { motion: "reduce" }) },
    { name: "n1-páginas:destaques", run: (page, t) => highlights(page, t, { motion: "no-preference" }) },
    { name: "n1-páginas:destaques · movimento reduzido", run: (page, t) => highlights(page, t, { motion: "reduce" }) },
    { name: "n1-páginas:destaques · ativar contra o sistema", run: highlightsAgainstSystem },
    { name: "n1-páginas:resumo numa folha", run: summaryPrinted },
  ];
}
