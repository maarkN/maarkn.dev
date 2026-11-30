/**
 * Casos da projeção em scripts/e2e-site.mjs (rebrand-04-projection,
 * docs/design/verificacoes.md 1 a 12, 32, 33 e 111 a 119): quando ela carrega,
 * a forma de cada seção, a tag, a linha-guia e o voo, as alternativas
 * estáticas, a perda do contexto, a aba oculta, o contraste com ela passando,
 * o toque, os quadros por segundo e o orçamento de JavaScript da home.
 *
 * Precisa de um Chrome com WebGL (o script sobe sem `--disable-gpu`). O
 * orçamento lê o .next/build-manifest.json deste checkout: vale contra o
 * `pnpm start` daqui.
 */
import { existsSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { measureContrast } from "./e2e-holo.mjs";
import { site } from "./e2e-chrome.mjs";

const THEMES = ["dusk", "light", "dracula"];
const STAGE = `document.querySelector("[data-stage]")`;
const STATE = `${STAGE}.dataset.projectionState`;
const FORM = `${STAGE}.dataset.form`;
/** A forma de cada seção (docs/design/projecao.md); "O que resolvo" começa caos e termina grade. */
const FORMS = [
  ["opening", "lens"],
  ["about", "globe"],
  ["experience", "helix"],
  ["cases", "screens"],
  ["solve", "chaos"],
  ["solve", "grid"],
  ["process", "ribbon"],
  ["tech", "orbits"],
  ["projects", "knot"],
  ["contact", "at"],
];
const SECTIONS = ["about", "experience", "cases", "solve", "process", "tech", "projects", "contact"];
const RAIL = 1180;
const BUDGET_KB = 60;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (selector) => `document.querySelector(${JSON.stringify(selector)})`;

async function live(page, timeout = 20000) {
  await page.waitFor(`${STATE} === "live"`, "a projeção no ar", timeout);
}

/**
 * Rola até o ponto em que a forma da estação toma conta: o topo da seção (ou
 * a metade dela, para a grade) logo acima da linha de leitura.
 */
async function station(page, section, at = 0) {
  if (section === "opening") {
    await page.evaluate(`scrollTo({ top: 0, behavior: "instant" })`);
  } else {
    await page.evaluate(
      `(() => { const r = ${$(`#${section}`)}.getBoundingClientRect(); scrollTo({ top: r.top + scrollY + r.height * ${at} - innerHeight * 0.36, behavior: "instant" }) })()`,
    );
  }
}

const formAt = async (page, section, at, form) => {
  await station(page, section, at);
  await page.waitFor(`${FORM} === ${JSON.stringify(form)}`, `a forma ${form} em ${section}`, 4000).catch(() => {});
  return page.evaluate(FORM);
};

/* ── quando carrega ─────────────────────────────────────────────────────── */

const MARKS = `(() => {
  const mark = (name) => performance.getEntriesByName(name)[0]?.startTime ?? null;
  const nav = performance.getEntriesByType("navigation")[0];
  const lcp = (window.__lcp ?? []).at(-1);
  return { load: mark("projection:load"), live: mark("projection:live"), loaded: nav?.loadEventEnd ?? null, lcp: lcp ? lcp.renderTime || lcp.loadTime : null };
})()`;

async function lateLoad(page, t, { width }) {
  await page.beforeLoad(`window.__lcp = []; new PerformanceObserver((list) => window.__lcp.push(...list.getEntries())).observe({ type: "largest-contentful-paint", buffered: true });`);
  await page.beforeLoad(`{ const draw = WebGLRenderingContext.prototype.drawArrays; WebGLRenderingContext.prototype.drawArrays = function (...args) { window.__points = args[2]; return draw.apply(this, args); }; }`);
  await site(page, "/en");
  await live(page);
  await sleep(300);
  const points = width < 980 ? 3200 : 6800;
  t.equal(await page.evaluate(`window.__points`), points, `em ${width} px, ${points} pontos`);
  const marks = await page.evaluate(MARKS);
  t.ok(marks.load !== null && marks.load >= marks.loaded, "a projeção começa a carregar depois do load", JSON.stringify(marks));
  t.ok(marks.lcp !== null && marks.load > marks.lcp, "e depois do maior texto pintado", JSON.stringify(marks));
  t.ok(await page.evaluate(`!!${$("[data-stage] canvas")}`), "e então desenha num canvas");
  t.equal(await page.evaluate(`${$("main")}.dataset.projection`), "live", "a imagem fixa sai de cena");

  /* Rede lenta: o texto e os botões aparecem antes de a projeção começar a carregar. */
  await page.call("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 48 * 1024, uploadThroughput: 24 * 1024 });
  await page.open("/en", { until: "dom" });
  await page.waitFor(`!!document.querySelector("h1") && document.querySelector("h1").checkVisibility()`, "o título", 30000);
  const early = await page.evaluate(`({ load: performance.getEntriesByName("projection:load").length, cta: ${$("main section a[href$='#contact']")}?.checkVisibility() ?? false })`);
  t.equal(early.load, 0, "rede lenta: com o título à vista, a projeção ainda não começou a carregar");
  t.ok(early.cta, "rede lenta: e os botões da abertura também estão à vista");
  await page.waitFor(`performance.getEntriesByName("projection:load").length > 0`, "a projeção começar a carregar", 60000);
  const slow = await page.evaluate(MARKS);
  t.ok(slow.load >= slow.loaded, "rede lenta: só depois do load", JSON.stringify(slow));
  await page.call("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Um GIF de 1 px, a resposta da imagem segurada. */
const GIF = "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const BUSY_MS = 1500;

/**
 * O `load` e a página ociosa, cada um de propósito. No `localhost` a página
 * hidrata depois do `load`, e carregar já na hidratação passaria pelo caso
 * acima; aqui uma imagem segurada atrasa o `load` até depois da hidratação.
 * Solta a imagem, a página fica ocupada por 1,5 s, em tarefas seguidas: a
 * projeção só começa a carregar depois disso.
 */
async function waits(page, t) {
  const held = [];
  const off = page.on("Fetch.requestPaused", ({ requestId }) => held.push(requestId));
  await page.call("Fetch.enable", { patterns: [{ urlPattern: "*/__held.gif", requestStage: "Request" }] });
  await page.beforeLoad(`
    document.addEventListener("DOMContentLoaded", () => document.body.append(Object.assign(new Image(), { src: "/__held.gif", alt: "" })));
    addEventListener("load", () => {
      const until = performance.now() + ${BUSY_MS};
      const busy = new MessageChannel();
      busy.port1.onmessage = () => {
        const started = performance.now();
        while (performance.now() - started < 25);
        if (performance.now() < until) busy.port2.postMessage(0);
        else performance.mark("busy:end");
      };
      busy.port2.postMessage(0);
    });`);
  await page.prefer({ scheme: "dark" });
  await page.open("/en", { until: "dom" });
  await page.waitFor(`${STATE} === "waiting"`, "a página hidratada", 20000);
  t.equal(await page.evaluate("document.readyState"), "interactive", "a página hidrata antes do load, com a imagem ainda chegando");
  await sleep(1500);
  const before = await page.evaluate(`({ ready: document.readyState, load: performance.getEntriesByName("projection:load").length, state: ${STATE} })`);
  t.equal(before, { ready: "interactive", load: 0, state: "waiting" }, "hidratada e sem o load, a projeção não começa a carregar");

  t.equal(held.length, 1, "a imagem foi segurada");
  await page.call("Fetch.fulfillRequest", { requestId: held[0], responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "image/gif" }], body: GIF });
  await live(page);
  const at = await page.evaluate(`({
    load: performance.getEntriesByName("projection:load")[0]?.startTime ?? null,
    loaded: performance.getEntriesByType("navigation")[0].loadEventEnd,
    busy: performance.getEntriesByName("busy:end")[0]?.startTime ?? null,
  })`);
  t.ok(at.load !== null && at.load >= at.loaded, "solta a imagem, começa depois do load", JSON.stringify(at));
  t.ok(at.busy !== null && at.load >= at.busy, `e espera a página ocupada ficar ociosa (${BUSY_MS} ms)`, JSON.stringify(at));
  await page.call("Fetch.disable");
  off();
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── a forma de cada seção ──────────────────────────────────────────────── */

/**
 * Onde a forma está desenhada: o centro, na horizontal, dos pixels que o
 * canvas acende, com todo o resto da página escondido. Também o meio da
 * janela e o lado do lugar que a seção declara para a forma.
 */
async function drawn(page, section) {
  await sleep(900);
  await page.evaluate(`document.head.append(Object.assign(document.createElement("style"), { id: "only-canvas", textContent: "body * { visibility: hidden !important } [data-stage] canvas { visibility: visible !important }" }))`);
  await sleep(150);
  const png = await page.screenshot();
  await page.evaluate(`document.getElementById("only-canvas").remove()`);
  return page.evaluate(`(async () => {
    const img = await createImageBitmap(await (await fetch("data:image/png;base64,${png.toString("base64")}")).blob());
    const g = new OffscreenCanvas(img.width, img.height).getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const { data } = g.getImageData(0, 0, img.width, img.height);
    const count = new Map();
    for (let i = 0; i < data.length; i += 4 * 97) {
      const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    const bg = [...count].sort((a, b) => b[1] - a[1])[0][0];
    const [r, gr, b] = [bg >> 16, (bg >> 8) & 255, bg & 255];
    /* Fora a faixa da barra de rolagem, que a captura desenha por cima. */
    const edge = img.width - 16;
    let sum = 0, lit = 0;
    for (let i = 0; i < data.length; i += 4) {
      const x = (i / 4) % img.width;
      if (x < edge && Math.abs(data[i] - r) + Math.abs(data[i + 1] - gr) + Math.abs(data[i + 2] - b) > 60) {
        sum += x;
        lit++;
      }
    }
    const slot = document.querySelector(${JSON.stringify(`[data-projection-slot="${section}"]`)}).getBoundingClientRect();
    /* Menos de mil pixels acesos não é uma forma: é a forma fora da tela. */
    return { x: lit >= 1000 ? Math.round(sum / lit) : null, lit, middle: innerWidth / 2, slot: [Math.round(slot.left), Math.round(slot.right)] };
  })()`);
}
const sideOf = (x, middle) => (x < middle ? "left" : "right");

async function forms(page, t, { width }) {
  await site(page, "/en");
  await live(page);
  const sides = [];
  for (const [section, form] of FORMS) {
    const at = form === "grid" ? 0.5 : 0;
    t.equal(await formAt(page, section, at, form), form, `descendo, ${section}: ${form}`);
    if (section === "about" || section === "experience" || section === "cases") sides.push([section, await drawn(page, section)]);
  }
  /* Passar de seção: a forma vai para o lugar que a seção seguinte declara, do
     outro lado a partir de 980 px; abaixo disso as seções têm uma coluna e o
     lugar é o mesmo, no meio. */
  for (const [section, at] of sides) {
    const inside = at.x !== null && at.x >= at.slot[0] && at.x <= at.slot[1];
    t.ok(inside, `descendo, ${section}: a forma está desenhada no lugar da seção`, JSON.stringify(at));
  }
  if (width >= 980) {
    const [about, experience, cases] = sides.map(([, at]) => sideOf(at.x ?? at.middle, at.middle));
    t.equal([about, experience, cases], ["right", "left", "right"], "de sobre mim para experiências e para os casos, a forma muda de lado");
  }
  const back = [];
  for (const [section, form] of [...FORMS].reverse()) {
    const at = form === "grid" ? 0.5 : 0;
    t.equal(await formAt(page, section, at, form), form, `subindo, ${section}: ${form}`);
    if (section === "experience" || section === "about") back.push([section, await drawn(page, section)]);
  }
  for (const [section, at] of back) {
    t.ok(at.x !== null && at.x >= at.slot[0] && at.x <= at.slot[1], `subindo, ${section}: a forma volta ao lugar da seção`, JSON.stringify(at));
  }
  if (width >= 980) {
    t.equal(back.map(([, at]) => sideOf(at.x ?? at.middle, at.middle)), ["left", "right"], "subindo de experiências para sobre mim, a forma volta de lado");
  }
  /* Saltos pelo trilho (ou pelo menu da base): a forma da seção que se alcança. */
  for (const [section, form] of [["tech", "orbits"], ["about", "globe"], ["contact", "at"]]) {
    await page.evaluate(`[...document.querySelectorAll(${JSON.stringify(`a[href="/en#${section}"]`)})].find((a) => a.closest("nav")).click()`);
    await page.waitFor(`location.hash === "#${section}"`, `o salto a ${section}`, 4000);
    await page.waitFor(`${FORM} === ${JSON.stringify(form)}`, `a forma ${form} depois do salto`, 4000).catch(() => {});
    t.equal(await page.evaluate(FORM), form, `um salto a ${section} chega a ${form}`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── a tag, a linha-guia e o voo ────────────────────────────────────────── */

/** Os nós da árvore de acessibilidade com este nome, por papel. */
async function named(page, name) {
  const { nodes } = await page.call("Accessibility.getFullAXTree");
  return nodes.filter((n) => !n.ignored && n.name?.value === name).map((n) => n.role?.value).sort();
}
const GARBLED = /[<>\\[\]{}=+*#%&]/;

async function tags(page, t, { width }) {
  await site(page, "/en");
  await live(page).catch(() => {});
  const tag = (id) => `${$(`#${id} [data-tag-slot] a`)}`;
  const shown = (id) => page.evaluate(`${tag(id)}.checkVisibility({ visibilityProperty: true })`);

  t.equal(await page.evaluate(`document.querySelectorAll("[data-tag-slot][data-tag=here]").length`), 0, "na abertura nenhuma tag está numa seção");
  const LEADS = `${$("[data-stage-lines]")}.hasAttribute("data-leads-on")`;
  if (width >= RAIL) {
    await page.waitFor(LEADS, "as linhas dos números", 3000).catch(() => {});
    t.ok(await page.evaluate(LEADS), "na abertura, uma linha leva da lente a cada número");
  }
  t.equal(await shown("about"), false, "e a de Sobre mim ainda não aparece");

  /* O foco fica onde está o tempo todo. */
  await page.evaluate(`${$("main section a[href$='#contact']")}.focus()`);
  const focused = await page.evaluate(`document.activeElement.outerHTML.slice(0, 80)`);

  await station(page, "about");
  await sleep(250);
  t.equal(await page.evaluate(`${$("#about [data-tag-slot]")}.dataset.tag`), "here", "ao entrar em Sobre mim, a tag aparece na seção");
  t.ok(await shown("about"), "e está à vista");
  const during = await named(page, "About me");
  const garbled = await page.evaluate(`[...document.querySelectorAll("[data-decode]")].map((d) => d.getAttribute("aria-hidden"))`);
  t.ok(garbled.every((v) => v === "true"), "o texto que decodifica é só decoração", JSON.stringify(garbled));
  t.equal(during.filter((r) => r === "region"), ["region"], "a seção continua com o próprio nome enquanto a tag se monta");
  await sleep(1300);
  const guide = await page.evaluate(`({ on: ${$("[data-stage-lines]")}.hasAttribute("data-guide-on"), d: ${$("path[data-guide]")}.getAttribute("d") })`);
  t.ok(guide.on && (guide.d.match(/L/g) ?? []).length === 2, "a linha-guia liga a projeção à tag: raso, cotovelo, subida", guide.d);
  t.equal(await page.evaluate(`${tag("about")}.textContent`), "About me", "montada, a tag diz o nome da seção");
  t.ok(!GARBLED.test(await page.evaluate(`${tag("about")}.innerText`)), "e o texto terminou de decodificar");

  await station(page, "experience");
  const flying = await page
    .waitFor(`!!${$("[data-stage] [data-flying]")}`, "a tag voando", 1500)
    .then(() => true, () => false);
  t.ok(flying, "na seção seguinte, a tag anterior voa até o trilho");
  if (flying) {
    t.equal(await page.evaluate(`${$("[data-stage] [data-flying]")}.closest("[aria-hidden=true]") !== null`), true, "o que voa é decoração, fora da árvore de acessibilidade");
    const links = (await named(page, "About me")).filter((r) => r === "link");
    t.ok(links.length <= 1, "e ninguém ouve a tag duas vezes", JSON.stringify(links));
  }
  await sleep(1200);
  t.equal(await page.evaluate(`!!${$("[data-stage] [data-flying]")}`), false, "e pousa");
  const railItem = `${width >= RAIL ? "nav" : "summary"} [data-section="about"]`;
  t.ok(await page.evaluate(`${$(railItem)}.hasAttribute("data-found") && !${$(railItem)}.hasAttribute("data-landing")`), "no trilho, ela fica");
  t.equal(await page.evaluate(`${$("#experience [data-tag-slot]")}.dataset.tag`), "here", "e a nova se monta do outro lado");
  t.equal(await shown("about"), false, "a anterior não está mais na seção");

  /* De volta a uma seção descoberta: a tag fica no trilho, marcada como atual. */
  await station(page, "about");
  await sleep(300);
  t.equal(await page.evaluate(`${$("#about [data-tag-slot]")}.dataset.tag`), "rail", "voltar a Sobre mim deixa a tag no trilho");
  if (width >= RAIL) t.equal(await page.evaluate(`${$('nav li[data-section="about"] a')}.getAttribute("aria-current")`), "location", "marcada como atual");

  t.equal(await page.evaluate(`document.activeElement.outerHTML.slice(0, 80)`), focused, "o foco não se moveu");
  await page.scroll({ to: "bottom" });
  await sleep(1500);
  /* O trilho (`nav > ol`) e o menu da base (a lista e as marcas do botão)
     estão no DOM em qualquer largura: cada um conta as oito, contato incluído. */
  const complete = await page.evaluate(`(() => {
    const found = (selector) => [...document.querySelectorAll(selector)].map((el) => el.dataset.section + (el.hasAttribute("data-found") ? "" : ":não"));
    return { rail: found("nav > ol > li[data-section]"), menu: found("nav details ul > li[data-section]"), marks: found("summary [data-section]") };
  })()`);
  t.equal(complete, { rail: SECTIONS, menu: SECTIONS, marks: SECTIONS }, "no fim, a última tag foi para o trilho, que fica completo");

  /* Com tudo descoberto, nenhuma seção tem a tag nela: as linhas dos números
     continuam sendo da abertura, e não saem da forma de outra seção. */
  for (const section of ["experience", "solve", "contact"]) {
    await station(page, section, -0.15);
    await sleep(600);
    t.equal(await page.evaluate(LEADS), false, `de volta, chegando a ${section}, nenhuma linha sai da forma para os números da abertura`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── as alternativas estáticas ──────────────────────────────────────────── */

const STILL_SHOWN = `document.querySelector("main").dataset.projection !== "live" && [...document.querySelectorAll("[data-projection-slot] svg > path")].every((p) => Number(getComputedStyle(p).opacity) > 0.3)`;

/** O trilho e as tags sem a projeção: entram, e (com movimento) voam. */
async function railWorks(page, t, label, { flies }) {
  await station(page, "about");
  await sleep(300);
  t.equal(await page.evaluate(`${$("#about [data-tag-slot]")}.dataset.tag`), "here", `${label}: a tag aparece na seção`);
  await station(page, "experience");
  let flew = false;
  for (let i = 0; i < 12; i++) {
    flew ||= await page.evaluate(`!!${$("[data-stage] [data-flying]")}`);
    await sleep(50);
  }
  t.equal(flew, flies, flies ? `${label}: a tag voa até o trilho` : `${label}: a tag entra no trilho sem voo`);
  await sleep(900);
  t.ok(await page.evaluate(`${$('[data-section="about"]')}.hasAttribute("data-found")`), `${label}: e o trilho a recebe`);
  t.equal(await page.evaluate(`!!${$("[data-stage] canvas")}`), false, `${label}: nenhum canvas`);
  t.ok(await page.evaluate(STILL_SHOWN), `${label}: as imagens fixas ficam`);
}

async function reduced(page, t) {
  await site(page, "/en", { motion: "reduce" });
  await page.waitFor(`${STATE}?.startsWith("still")`, "a decisão da projeção", 5000);
  t.equal(await page.evaluate(STATE), "still:reduced-motion", "com movimento reduzido, a projeção fica parada");
  await railWorks(page, t, "movimento reduzido", { flies: false });
  t.equal(await page.evaluate(`${$("#about [data-tag-slot]")}.hasAttribute("data-assembling")`), false, "a tag não se monta: aparece");
  const moving = await page.evaluate(`document.getAnimations().filter((a) => a.playState === "running").map((a) => a.animationName ?? a.constructor.name)`);
  t.equal(moving, [], "nada se move");
  t.equal(page.errors, [], "nenhum erro no console");
}

async function noWebgl(page, t) {
  await page.beforeLoad(`{ const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : get.call(this, type, ...rest); }; }`);
  await site(page, "/en");
  await page.waitFor(`${STATE}?.startsWith("still")`, "a decisão da projeção", 15000);
  t.equal(await page.evaluate(STATE), "still:no-webgl", "sem WebGL, a projeção fica na imagem fixa");
  await railWorks(page, t, "sem WebGL", { flies: true });
  t.equal(page.errors, [], "nenhum erro no console");
}

async function saveData(page, t) {
  await page.beforeLoad(`Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true });`);
  await site(page, "/en");
  await page.waitFor(`${STATE}?.startsWith("still")`, "a decisão da projeção", 5000);
  t.equal(await page.evaluate(STATE), "still:save-data", "com economia de dados, a projeção fica na imagem fixa");
  await sleep(2500);
  t.equal(await page.evaluate(`performance.getEntriesByName("projection:live").length`), 0, "e o motor nem é baixado");
  await railWorks(page, t, "economia de dados", { flies: true });
  t.equal(page.errors, [], "nenhum erro no console");
}

async function contextLoss(page, t) {
  await page.beforeLoad(`{ window.__draws = 0; const draw = WebGLRenderingContext.prototype.drawArrays; WebGLRenderingContext.prototype.drawArrays = function (...args) { window.__draws++; return draw.apply(this, args); }; }`);
  await site(page, "/en");
  await live(page);
  const lose = `(() => { const gl = ${$("[data-stage] canvas")}.getContext("webgl"); window.__lose = gl.getExtension("WEBGL_lose_context"); window.__lose.loseContext(); })()`;
  await page.evaluate(lose);
  await sleep(300);
  const stopped = await page.evaluate(`window.__draws`);
  await sleep(300);
  t.equal(await page.evaluate(`window.__draws`), stopped, "sem o contexto, nada é desenhado");
  await page.evaluate(`window.__lose.restoreContext()`);
  await sleep(600);
  t.ok((await page.evaluate(`window.__draws`)) > stopped, "o contexto volta e a projeção também, uma vez");
  t.equal(await page.evaluate(STATE), "live", "ainda no ar");
  await page.evaluate(lose);
  await sleep(600);
  t.equal(await page.evaluate(STATE), "still:context", "na segunda perda, a projeção some");
  t.equal(await page.evaluate(`!!${$("[data-stage] canvas")}`), false, "sem deixar o canvas");
  await sleep(800);
  t.ok(await page.evaluate(STILL_SHOWN), "e as imagens fixas voltam");
  await station(page, "experience");
  await sleep(300);
  t.equal(await page.evaluate(`${$("#experience [data-tag-slot]")}.dataset.tag`), "here", "a página continua funcionando");
  t.equal(page.errors, [], "nenhum erro no console");
}

async function hiddenTab(page, t) {
  await page.beforeLoad(`{ window.__draws = 0; const draw = WebGLRenderingContext.prototype.drawArrays; WebGLRenderingContext.prototype.drawArrays = function (...args) { window.__draws++; return draw.apply(this, args); }; }`);
  await site(page, "/en");
  await live(page);
  const hide = (hidden) =>
    page.evaluate(`(() => { Object.defineProperty(document, "visibilityState", { value: ${JSON.stringify(hidden ? "hidden" : "visible")}, configurable: true }); Object.defineProperty(document, "hidden", { value: ${hidden}, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); })()`);
  await hide(true);
  await sleep(100);
  const before = await page.evaluate(`window.__draws`);
  await sleep(700);
  t.equal(await page.evaluate(`window.__draws`), before, "com a aba oculta, a projeção para de desenhar");
  t.ok(await page.evaluate(`${STAGE}.hasAttribute("data-paused")`), "e diz que parou");
  await hide(false);
  await sleep(400);
  t.ok((await page.evaluate(`window.__draws`)) > before, "de volta à aba, volta a desenhar");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── contraste com a projeção passando ──────────────────────────────────── */

/** What is fixed over the page: hidden while measuring, so the text under it is measured against what is behind it. */
const CHROME = `header, nav:has(> details), nav:has(> ol), div:has(> button[aria-haspopup=dialog])`;

async function contrast(page, t, { theme }) {
  await site(page, "/pt-BR", { theme });
  await live(page);
  /* Em cada lugar: parada numa seção, e no meio da passagem para a seguinte, quando a forma cruza o texto. */
  const places = [
    ["abertura", "opening", 0],
    ["sobre mim", "about", 0],
    ["passando para experiências", "experience", -0.3],
    ["o que resolvo", "solve", 0.2],
    ["passando para o processo", "process", -0.3],
    ["contato", "contact", 0],
    /* Pouco antes de cada seção, quando a forma já vem e cruza o texto que
       sai e o que entra: sem as zonas de leitura, é aqui que o contraste cai. */
    ...SECTIONS.map((section) => [`chegando a ${section}`, section, -0.15]),
    ["chegando a solve, mais cedo", "solve", -0.3],
  ];
  for (const [label, section, at] of places) {
    await station(page, section, at);
    await sleep(1600);
    await page.evaluate(`for (const el of document.querySelectorAll(${JSON.stringify(CHROME)})) el.style.visibility = "hidden"`);
    await measureContrast(page, t, `${theme}, ${label}`, "main", 3);
    await page.evaluate(`for (const el of document.querySelectorAll(${JSON.stringify(CHROME)})) el.style.visibility = ""`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o toque e o ponteiro ───────────────────────────────────────────────── */

async function touch(page, t, { width }) {
  await site(page, "/en");
  await live(page);
  await station(page, "about");
  await sleep(800);
  const center = await page.evaluate(`(() => { const r = ${$("[data-projection-slot=about]")}.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`);
  const hit = await page.evaluate(`document.elementsFromPoint(${center.x}, ${center.y}).filter((el) => el.closest("[data-stage]")).length`);
  t.equal(hit, 0, `em ${width} px, nada da projeção recebe o ponteiro`);
  await page.hover(center);
  await sleep(200);
  await page.call("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  const before = await page.evaluate("scrollY");
  await page.call("Input.synthesizeScrollGesture", { x: Math.round(center.x), y: Math.round(center.y), yDistance: -400, speed: 1200, gestureSourceType: "touch" });
  await sleep(400);
  const after = await page.evaluate("scrollY");
  t.ok(after - before > 200, "rolar tocando sobre a projeção rola a página", `${before} → ${after}`);
  await page.call("Emulation.setTouchEmulationEnabled", { enabled: false });
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── quadros por segundo ────────────────────────────────────────────────── */

async function frames(page, t, { width, height }) {
  await site(page, "/en");
  await live(page);
  await page.evaluate(`(() => { window.__frames = []; const tick = (now) => { window.__frames.push(now); if (window.__frames.length < 100000) requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`);
  const started = await page.evaluate("performance.now()");
  await page.call("Input.synthesizeScrollGesture", { x: Math.round(width / 2), y: Math.round(height / 2), yDistance: -6000, speed: 1500, gestureSourceType: "mouse" });
  const ended = await page.evaluate("performance.now()");
  const fps = await page.evaluate(`(() => { const f = window.__frames.filter((t) => t >= ${started} && t <= ${ended}); return f.length / ((${ended} - ${started}) / 1000); })()`);
  t.ok(fps > 45, "rolagem contínua da home acima de 45 quadros por segundo", `${fps.toFixed(1)} qps`);
  t.equal(await page.evaluate(STATE), "live", "e a projeção continua no ar");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o orçamento ────────────────────────────────────────────────────────── */

async function budget(page, t) {
  const manifest = new URL("../.next/build-manifest.json", import.meta.url);
  if (!existsSync(manifest)) {
    t.ok(false, "não medido: falta .next/build-manifest.json (rode pnpm build aqui)");
    return;
  }
  const { rootMainFiles, polyfillFiles } = JSON.parse(readFileSync(manifest, "utf8"));
  const framework = new Set([...rootMainFiles, ...polyfillFiles].map((f) => `/_next/${f}`));
  await site(page, "/en");
  await live(page);
  await sleep(1500);
  const scripts = await page.evaluate(`[...new Set(performance.getEntriesByType("resource").filter((r) => r.initiatorType === "script" || r.name.endsWith(".js")).map((r) => new URL(r.name).pathname).filter((p) => p.startsWith("/_next/static/")))]`);
  let own = 0;
  for (const path of scripts.filter((p) => !framework.has(p))) {
    const body = Buffer.from(await (await fetch(new URL(path, await page.evaluate("location.origin")), { headers: { "accept-encoding": "identity" } })).arrayBuffer());
    own += gzipSync(body, { level: 6 }).length;
  }
  t.ok(own / 1024 < BUDGET_KB, `com a projeção no ar, o JavaScript próprio da home soma menos de ${BUDGET_KB} kB comprimidos`, `${(own / 1024).toFixed(1)} kB`);
  t.equal(page.errors, [], "nenhum erro no console");
}

export function projectionCases({ width, height }) {
  return [
    { name: "projeção:carga tardia", run: (page, t) => lateLoad(page, t, { width }) },
    { name: "projeção:espera o load e a página ociosa", run: waits },
    { name: "projeção:formas", run: (page, t) => forms(page, t, { width }) },
    { name: "projeção:tag e linha-guia", run: (page, t) => tags(page, t, { width }) },
    { name: "projeção:movimento reduzido", run: reduced },
    { name: "projeção:sem WebGL", run: noWebgl },
    { name: "projeção:economia de dados", run: saveData },
    { name: "projeção:perda de contexto", run: contextLoss },
    { name: "projeção:aba oculta", run: hiddenTab },
    ...THEMES.map((theme) => ({ name: `projeção:contraste ${theme}`, run: (page, t) => contrast(page, t, { theme }) })),
    { name: "projeção:toque", run: (page, t) => touch(page, t, { width }) },
    { name: "projeção:quadros", run: (page, t) => frames(page, t, { width, height }) },
    { name: "projeção:orçamento", run: budget },
  ];
}
