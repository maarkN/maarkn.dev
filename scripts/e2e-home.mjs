/**
 * Casos da home do N1 em scripts/e2e-site.mjs (change n1-redesign): as dez
 * seções sem JavaScript, a home percorrida com a roda, as âncoras de antes,
 * o contato (a janela da mensagem, com a action de verdade), a fixação sem
 * ancestral que role (T10), o movimento reduzido pelo rodapé e o axe.
 *
 * Os fluxos de cada seção têm os casos da área: a corrida (`n1:corrida:`), as
 * demos (`garagem:`), as rotas do Talk+ (`n1-talk:`), o voo, a falha simulada
 * e a stack (`voo:`, `stack:`), os filtros da Trajetória, o piloto e o hangar
 * (`n1-career:`) e o Rádio (`n1-rádio:`). A troca de idioma na seção lida é
 * `idioma:seção lida na home`.
 *
 * O contato passa pela action de verdade, mas nunca manda uma mensagem: o
 * envio que dá certo leva a armadilha dos robôs preenchida, que a action
 * aceita sem chamar a Resend, com ou sem RESEND_API_KEY. Contra a produção,
 * só os casos que leem (DEPLOY.md §11).
 */
import { readFileSync } from "node:fs";
import { axe, covered, noOverflow, scrollStopped, site, visible } from "./e2e-chrome.mjs";

/** As seções da home, na ordem (SECTIONS de src/lib/site/pages.ts). */
const SECTIONS = ["start", "engineering", "performance", "projects", "talk", "method", "stack", "career", "about", "contact"];
/** As âncoras da home de antes do N1 e a seção em que cada uma cai (OLD_ANCHORS). */
const OLD_ANCHORS = { about: "about", projects: "projects", contact: "contact", experience: "career", cases: "projects", solve: "method", process: "method", tech: "stack" };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const read = (locale) => JSON.parse(readFileSync(new URL(`../src/dictionaries/${locale}.json`, import.meta.url), "utf8"));
const DICT = { en: read("en"), "pt-BR": read("pt-BR") };
const $ = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
const OPEN = `[...document.querySelectorAll("dialog")].find((d) => d.open)`;

/* ── sem JavaScript ─────────────────────────────────────────────────────── */

async function withoutScript(page, t, { locale }) {
  await page.call("Emulation.setScriptExecutionDisabled", { value: true });
  await page.prefer({ scheme: "dark" });
  await page.open(`/${locale}`);

  const ids = await page.evaluate(`[...document.querySelectorAll("#content section[id]")].map((s) => s.id)`);
  t.equal(ids, SECTIONS, "as dez seções, em ordem");
  t.equal(await page.evaluate(`document.querySelectorAll("h1").length`), 1, "um único h1");
  t.ok(await page.evaluate(visible("h1")), "a abertura está à vista");
  for (const id of SECTIONS) {
    const shown = await page.evaluate(
      `(() => { const s = ${$(`#${id}`)}; const h = s.querySelector("h1, h2");
        return !!h && s.checkVisibility() && h.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && s.innerText.trim().length > 40 })()`,
    );
    t.ok(shown, `${id}: título e texto à vista`);
  }
  /* O que só responde com JavaScript não aparece, para não parecer que funciona. */
  /* O traço de início do telefone é desenho (`aria-hidden`), não controle. */
  const dead = await page.evaluate(`[...document.querySelectorAll("#content button")]
    .filter((b) => !b.closest("[aria-hidden=true]") && b.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && b.getBoundingClientRect().width > 0)
    .map((b) => (b.closest("section[id]")?.id ?? "?") + ": " + (b.getAttribute("aria-label") || b.textContent.trim()).slice(0, 30))`);
  t.equal(dead, [], "nenhum botão à vista, que não responderia");
  t.ok(await page.evaluate(visible(`#contact a[href="mailto:contact@maarkn.dev"]`)), "e o e-mail do contato é um link");
  t.equal(await page.evaluate(visible("[data-radio]")), false, "o Rádio não aparece");
  await noOverflow(page, t, "sem JavaScript");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── percurso ───────────────────────────────────────────────────────────── */

/**
 * A home inteira com a roda, do topo ao fim: cada seção passa pela tela, uma
 * depois da outra, sem sobreposição nem rolagem lateral em parada nenhuma.
 */
async function walk(page, t, { width }) {
  await site(page, "/en");
  const seen = new Set();
  const wide = [];
  const end = await page.scroll({
    to: "bottom",
    onStep: async () => {
      const step = await page.evaluate(`({
        shown: [...document.querySelectorAll("#content section[id]")].filter((s) => { const r = s.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).map((s) => s.id),
        wide: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        y: Math.round(scrollY),
      })`);
      step.shown.forEach((id) => seen.add(id));
      if (step.wide) wide.push(step.y);
    },
  });
  t.ok(end.max - end.top <= 1, "a rolagem chega ao fim", `faltam ${end.max - end.top}px`);
  t.equal(SECTIONS.filter((id) => !seen.has(id)), [], "toda seção passou pela tela");
  t.equal(wide, [], `sem rolagem lateral em ${width} px, em parada nenhuma`);
  const order = await page.evaluate(`(() => {
    const boxes = [...document.querySelectorAll("#content section[id]")].map((s) => { const r = s.getBoundingClientRect(); return { id: s.id, top: r.top + scrollY, bottom: r.bottom + scrollY }; });
    return boxes.slice(1).filter((box, i) => box.top < boxes[i].bottom - 1).map((box, i) => boxes[i].id + " / " + box.id);
  })()`);
  t.equal(order, [], "as seções em sequência, sem sobreposição");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── âncoras ────────────────────────────────────────────────────────────── */

/** As âncoras que já circularam: cada uma abre a home na seção dela, com o título à vista. */
async function anchors(page, t) {
  for (const [anchor, section] of Object.entries(OLD_ANCHORS)) {
    await page.open("/en/links"); // outro documento: uma âncora sozinha não carrega nada
    await site(page, `/en#${anchor}`);
    await page.waitFor(`${covered(`#${section} h2`)} === null`, `#${section} à vista`, 5000).catch(() => {});
    await scrollStopped(page);
    t.equal(await page.evaluate(covered(`#${section} h2`)), null, `/en#${anchor} abre a home em #${section}`);
  }
  await page.open("/en/links");
  await site(page, "/en#nowhere");
  t.equal(await page.evaluate(`Math.round(scrollY)`), 0, "uma âncora desconhecida abre no topo");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── contato ────────────────────────────────────────────────────────────── */

async function fill(page, values) {
  for (const [name, value] of Object.entries(values)) {
    await page.click(`dialog[open] [name=${name}]`);
    await page.evaluate(`${$(`dialog[open] [name=${name}]`)}.select?.()`);
    await page.type(value);
  }
}

const TRAP = "e2e-never-sends";

/**
 * "Escrever mensagem": a janela com o formulário, a validação do servidor com
 * o foco no primeiro campo recusado, a falha que guarda o texto e oferece o
 * e-mail, tentar de novo, a confirmação e o limite de uma mensagem por minuto.
 */
async function contact(page, t) {
  const c = DICT.en.site.n1.contact;
  await site(page, "/en#contact");
  await scrollStopped(page);
  const write = `[...document.querySelectorAll("#contact button")].find((b) => b.textContent.includes(${JSON.stringify(c.write)}))`;
  await page.evaluate(`${write}.setAttribute("data-e2e", "write")`);
  await page.waitFor(`!!${$("[data-e2e=write][data-ready]")}`, "Escrever mensagem responder", 5000);
  await page.click("[data-e2e=write]");
  await page.waitFor(`!!${OPEN}?.querySelector("form")`, "a mensagem abrir", 8000);
  t.ok(await page.evaluate(`${OPEN}.contains(document.activeElement)`), "a janela abre com o foco dentro");

  await fill(page, { name: "A", email: "nope@", message: "hi" });
  await page.click("dialog[open] button[type=submit]");
  await page.waitFor(`document.querySelectorAll("dialog[open] [aria-invalid=true]").length === 3`, "os erros do servidor", 8000);
  t.equal(await page.evaluate(`document.activeElement.getAttribute("name")`), "name", "o servidor recusa, e o foco vai ao primeiro campo com erro");
  const errors = await page.evaluate(`["name", "email", "message"].map((n) => document.getElementById(${$("dialog[open] [name=name]")}.closest("form").querySelector("[name=" + n + "]").getAttribute("aria-describedby"))?.textContent)`);
  t.equal(errors, [c.errors.name, c.errors.email, c.errors.message], "cada erro diz como corrigir, ligado ao seu campo");
  t.equal(await page.evaluate(`${$("dialog[open] [name=message]")}.value`), "hi", "o que foi escrito continua");

  /* Daqui em diante a armadilha dos robôs vai preenchida: a action responde
     sucesso sem chamar a Resend (submitContact), mesmo que o pedido escape da
     interceptação. Contra a produção, um envio de verdade mandaria um e-mail a
     site.email. */
  await page.evaluate(`${$("dialog[open] [name=website]")}.value = ${JSON.stringify(TRAP)}`);

  /* A falha do envio: a action responde erro. */
  await page.call("Fetch.enable", { patterns: [{ urlPattern: "*/en*", requestStage: "Request" }] });
  let failing = true;
  const reached = [];
  const off = page.on("Fetch.requestPaused", ({ requestId, request }) => {
    const action = Object.keys(request.headers).some((h) => h.toLowerCase() === "next-action");
    if (action && !failing) reached.push(request.postData ?? "");
    if (action && failing) void page.call("Fetch.fulfillRequest", { requestId, responseCode: 500, body: "" });
    else void page.call("Fetch.continueRequest", { requestId });
  });
  await fill(page, { name: "Ana Example", email: "ana@example.com", message: "We need an app for our clinic." });
  await page.click("dialog[open] button[type=submit]");
  await page.waitFor(`!!${$("dialog[open] [role=alert]")}`, "o aviso de falha", 8000);
  t.equal(await page.evaluate(`${$("dialog[open] [name=message]")}.value`), "We need an app for our clinic.", "na falha, o texto digitado permanece");
  t.ok(await page.evaluate(`!!${$("dialog[open] [role=alert] a[href='mailto:contact@maarkn.dev']")}`), "com o e-mail como outro caminho");
  t.ok(await page.evaluate(`document.activeElement === ${$("dialog[open] [role=alert]")}`), "e o aviso com o foco, para ser lido");

  failing = false;
  t.equal(await page.evaluate(`${$("dialog[open] [name=website]")}.value`), TRAP, "a armadilha continua preenchida");
  await page.evaluate(`[...document.querySelectorAll("dialog[open] [role=alert] button")].find((b) => b.textContent.includes(${JSON.stringify(c.retry)})).setAttribute("data-e2e", "retry")`);
  await page.click("[data-e2e=retry]");
  await page.waitFor(`${OPEN}?.querySelector("[role=status]")?.textContent.includes(${JSON.stringify(c.sent.title)})`, "o envio", 8000);
  off();
  await page.call("Fetch.disable");
  t.ok(true, "tentar de novo envia, e a janela confirma o envio");
  t.ok(
    reached.length === 1 && reached[0].includes(TRAP),
    "o envio chega à action com a armadilha preenchida: nenhum e-mail sai, nem contra a produção",
    `${reached.length} envio(s)`,
  );

  await page.evaluate(`[...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent.includes(${JSON.stringify(c.sent.again)})).setAttribute("data-e2e", "again")`);
  await page.click("[data-e2e=again]");
  await page.waitFor(`document.activeElement?.getAttribute("name") === "name"`, "o formulário de novo", 3000);
  t.equal(await page.evaluate(`${$("dialog[open] [name=message]")}.value`), "", "escrever outra começa vazio, com o foco no nome");
  await fill(page, { name: "Ana Example", email: "ana@example.com", message: "One more thing about the app." });
  await page.evaluate(`${$("dialog[open] [name=website]")}.value = ${JSON.stringify(TRAP)}`);
  const wait = JSON.stringify(c.wait.split("{seconds}")[0]);
  await page.click("dialog[open] button[type=submit]");
  await page.waitFor(`${OPEN}?.querySelector("[aria-live]")?.textContent.startsWith(${wait})`, "o limite", 4000);
  t.ok(true, "o limite de uma mensagem por minuto vale também aqui");

  await page.press("Escape");
  await page.waitFor(`!${OPEN}`, "a janela fechar", 3000);
  t.ok(await page.evaluate(`document.activeElement?.dataset.e2e === "write"`), "Esc fecha e devolve o foco a Escrever mensagem");
  t.equal(page.errors.filter((e) => !/500/.test(e)), [], "nenhum erro no console além da falha simulada");
}

/* ── fixação (T10) ──────────────────────────────────────────────────────── */

/**
 * O que fica fixo na rolagem usa `position: sticky`, que para de funcionar em
 * silêncio se um ancestral rolar (`overflow` hidden, auto ou scroll). Para
 * cada elemento fixado da home nesta tela: nenhum ancestral rola, e ele fica
 * parado no lugar enquanto a seção passa por baixo.
 */
const PINNED = `[...document.querySelectorAll("#content *")]
  .filter((el) => getComputedStyle(el).position === "sticky" && el.checkVisibility() && el.getBoundingClientRect().height > 0)
  .map((el, i) => {
    el.dataset.e2ePinned = String(i);
    /* A arte da corrida fica ao lado das três seções dela, não dentro de uma. */
    const section = el.closest("section[id]")?.id ?? (el.closest("[data-race]") || el.matches("[data-race]") ? "race" : "?");
    const rolls = [];
    for (let box = el.parentElement; box; box = box.parentElement) {
      const s = getComputedStyle(box);
      if ([s.overflowX, s.overflowY].some((v) => v === "hidden" || v === "auto" || v === "scroll")) rolls.push(box.tagName + "." + String(box.className).slice(0, 30) + " " + s.overflowX + "/" + s.overflowY);
    }
    /* Ele só anda dentro da caixa de conteúdo do pai: o trecho fixo é o que sobra dela. */
    const ps = getComputedStyle(el.parentElement), box = el.parentElement.getBoundingClientRect(), r = el.getBoundingClientRect();
    const padTop = parseFloat(ps.paddingTop) || 0, padBottom = parseFloat(ps.paddingBottom) || 0;
    return { i, name: section + " " + String(el.className).split(" ")[0], rolls, top: parseFloat(getComputedStyle(el).top) || 0,
      from: box.top + scrollY + padTop, room: box.height - padTop - padBottom - r.height };
  })`;

async function pinning(page, t, { width, height, expect }) {
  await page.density(1, { width, height });
  await site(page, "/en");
  const pinned = await page.evaluate(PINNED);
  const names = pinned.map((p) => p.name);
  for (const section of expect) {
    t.ok(names.some((name) => name.startsWith(`${section} `)), `${width}×${height}: há o que fixar em #${section}`, names.join(", "));
  }
  for (const p of pinned) {
    t.equal(p.rolls, [], `${width}×${height}, ${p.name}: nenhum ancestral rola`);
    if (p.room < 120) continue;
    /* Duas paradas dentro do trecho em que ele fica fixo, sem rolagem suave. */
    const tops = [];
    for (const into of [0.3, 0.7]) {
      const y = Math.round(p.from - p.top + p.room * into);
      await page.evaluate(`window.scrollTo({ top: ${y}, behavior: "instant" })`);
      await sleep(250);
      tops.push(await page.evaluate(`Math.round(document.querySelector('[data-e2e-pinned="${p.i}"]').getBoundingClientRect().top)`));
    }
    t.ok(
      tops.every((top) => Math.abs(top - p.top) <= 1),
      `${width}×${height}, ${p.name}: fica parado a ${p.top} px do topo enquanto a seção passa`,
      tops.join(", "),
    );
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── movimento reduzido pelo rodapé ─────────────────────────────────────── */

/** As animações que rodam, anotadas a cada 10 ms. */
const WATCH_MOTION = `window.__moved = [];
  setInterval(() => {
    for (const a of document.getAnimations()) {
      const { duration } = a.effect.getComputedTiming();
      if (a.playState === "running" && duration > 1) window.__moved.push((a.animationName || a.transitionProperty || "?") + " " + (a.effect.pseudoElement || String(a.effect.target?.className).slice(0, 40)));
    }
  }, 10);`;

/**
 * O botão do rodapé liga o movimento reduzido: a home inteira percorrida sem
 * nenhuma animação nem transição, nada fixado no voo, e todo bloco à vista no
 * fim de cada seção.
 */
async function reducedByFooter(page, t) {
  await site(page, "/en", { before: WATCH_MOTION });
  await page.scroll({ to: "bottom" });
  const reduce = JSON.stringify(DICT.en.site.n1.chrome.footer.reduce);
  await page.evaluate(`[...document.querySelectorAll("footer button")].find((b) => b.textContent === ${reduce}).setAttribute("data-e2e", "reduce")`);
  await page.click("[data-e2e=reduce]");
  t.equal(await page.evaluate(`document.documentElement.getAttribute("data-motion")`), "reduce", "o rodapé liga o movimento reduzido");
  await page.evaluate(`window.scrollTo({ top: 0, behavior: "instant" })`);
  /* O que já corria antes do clique (o hangar entrando) termina; nada novo começa. */
  await page.waitFor(`document.getAnimations().every((a) => a.playState !== "running" || a.effect.getComputedTiming().duration <= 1)`, "o que corria terminar", 4000).catch(() => {});
  await sleep(100);
  await page.evaluate(`window.__moved = []`);
  const hidden = new Set();
  await page.scroll({
    to: "bottom",
    onStep: async () => {
      for (const block of await page.evaluate(`[...document.querySelectorAll("#content [data-enter]")]
        .filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && el.checkVisibility() && getComputedStyle(el).opacity !== "1"; })
        .map((el) => (el.closest("section[id]")?.id ?? "?") + ": " + el.textContent.trim().slice(0, 30))`)) hidden.add(block);
    },
  });
  t.equal([...new Set(await page.evaluate(`window.__moved`))], [], "a home inteira sem nada se mexer");
  t.equal([...hidden], [], "e nenhum bloco à vista esperando para entrar");
  t.equal(
    await page.evaluate(`[...document.querySelectorAll("#method *")].filter((el) => getComputedStyle(el).position === "sticky").length`),
    0,
    "o voo não fica fixo",
  );
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── aparência ──────────────────────────────────────────────────────────── */

async function look(page, t, { locale }) {
  await site(page, `/${locale}`, { motion: "reduce" });
  await page.scroll({ to: "bottom" });
  await page.scroll({ to: "top" });
  await axe(page, t, `/${locale}`, { atLeast: 40 });
  await noOverflow(page, t, `/${locale}`);
  t.equal(page.errors, [], "nenhum erro no console");
}

export function homeCases({ width }) {
  return [
    ...["en", "pt-BR"].map((locale) => ({ name: `home:sem JavaScript:${locale}`, run: (page, t) => withoutScript(page, t, { locale }) })),
    { name: "home:percurso", run: (page, t) => walk(page, t, { width }) },
    { name: "home:âncoras de antes", run: anchors },
    { name: "home:contato", run: contact },
    { name: "home:fixação 1440", run: (page, t) => pinning(page, t, { width: 1440, height: 900, expect: ["race", "projects", "method", "career", "about"] }) },
    { name: "home:fixação 900", run: (page, t) => pinning(page, t, { width: 900, height: 900, expect: ["projects", "about"] }) },
    { name: "home:fixação 390", run: (page, t) => pinning(page, t, { width: 390, height: 844, expect: ["projects", "about"] }) },
    { name: "home:movimento reduzido pelo rodapé", run: reducedByFooter },
    ...["en", "pt-BR"].map((locale) => ({ name: `home:aparência ${locale}`, run: (page, t) => look(page, t, { locale }) })),
  ];
}
