/**
 * Casos do N1 em scripts/e2e-site.mjs (change n1-redesign): o orçamento de
 * JavaScript da home, o som baixado só no clique, a home parada sem quadro do
 * motor nem recálculo de layout, as fontes de cada página, o botão do Rádio
 * (parado com movimento reduzido e sem deslocar a página ao rolar), a
 * impressão antes da rolagem e a passagem entre páginas.
 *
 * O orçamento lê o .next/build-manifest.json deste checkout: vale contra o
 * `pnpm start` daqui. Convive com `projeção:orçamento` até o grupo 11, que
 * tira a projeção.
 */
import { existsSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { site } from "./e2e-chrome.mjs";

const BUDGET_KB = 60;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Os scripts de /_next/static/ que a página baixou até agora. */
const SCRIPTS = `[...new Set(performance.getEntriesByType("resource")
  .filter((r) => r.initiatorType === "script" || r.name.endsWith(".js"))
  .map((r) => new URL(r.name).pathname)
  .filter((p) => p.startsWith("/_next/static/")))]`;

/** Conta os pedidos de quadro, desde antes de qualquer script da página. */
const COUNT_FRAMES = `(() => {
  const ask = window.requestAnimationFrame.bind(window);
  window.__n1Frames = 0;
  window.requestAnimationFrame = (callback) => { window.__n1Frames += 1; return ask(callback); };
})();`;

const SOUND = `document.querySelector("header button[aria-pressed]")`;
const en = JSON.parse(readFileSync(new URL("../src/dictionaries/en.json", import.meta.url), "utf8"));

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
  // Parada, depois do load: o que a home baixa sozinha. A busca, o som, o
  // Rádio e as demos só descem quando abertos, e aqui nada é aberto.
  await sleep(2500);
  const scripts = await page.evaluate(SCRIPTS);
  const origin = await page.evaluate("location.origin");
  let own = 0;
  const sizes = [];
  for (const path of scripts.filter((p) => !framework.has(p))) {
    const body = Buffer.from(await (await fetch(new URL(path, origin), { headers: { "accept-encoding": "identity" } })).arrayBuffer());
    const size = gzipSync(body, { level: 6 }).length;
    own += size;
    sizes.push(`${path.split("/").pop()} ${(size / 1024).toFixed(1)}`);
  }
  t.ok(
    own / 1024 < BUDGET_KB,
    `o JavaScript próprio da home soma menos de ${BUDGET_KB} kB comprimidos`,
    `${(own / 1024).toFixed(1)} kB em ${sizes.length} arquivos: ${sizes.join(", ")}`,
  );
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o som ──────────────────────────────────────────────────────────────── */

async function soundOnClick(page, t) {
  await site(page, "/en");
  await sleep(1500);
  const before = await page.evaluate(SCRIPTS);
  t.equal(await page.evaluate(`${SOUND}.getAttribute("aria-pressed")`), "false", "o som começa desligado");
  await page.click("header button[aria-pressed]");
  const unavailable = JSON.stringify(en.site.n1.chrome.sound.unavailable);
  await page.waitFor(`${SOUND}.getAttribute("aria-pressed") === "true" || ${SOUND}.textContent.includes(${unavailable})`, "o som responder", 8000);
  const after = await page.evaluate(SCRIPTS);
  const fetched = after.filter((path) => !before.includes(path));
  t.ok(fetched.length > 0, "o código do áudio só desce no clique", fetched.join(", "));
  await page.click("header button[aria-pressed]");
  await page.waitFor(`${SOUND}.getAttribute("aria-pressed") === "false"`, "o som desligar", 3000);
  await page.reload();
  await sleep(800);
  t.equal(await page.evaluate(`${SOUND}.getAttribute("aria-pressed")`), "false", "e começa desligado de novo na próxima carga");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── a home parada ──────────────────────────────────────────────────────── */

/** Os contadores do Chrome: quantas vezes o layout e o estilo foram recalculados. */
async function metrics(page) {
  const { metrics: list } = await page.call("Performance.getMetrics");
  return Object.fromEntries(list.map(({ name, value }) => [name, value]));
}

async function still(page, t) {
  await site(page, "/en", { before: COUNT_FRAMES });
  await page.call("Performance.enable", {});
  /* O pulso do Rádio (de 1,6 s a 9,6 s da carga) repinta, sem recalcular o layout. */
  await sleep(1500);
  const start = await page.evaluate("window.__n1Frames");
  const before = await metrics(page);
  await sleep(5000);
  const after = await metrics(page);
  const asked = (await page.evaluate("window.__n1Frames")) - start;
  t.equal(asked, 0, "com a home parada por 5 s, nenhum quadro é pedido");
  /* O relógio do rodapé muda a cada minuto: no máximo uma vez nesses 5 s. */
  const layouts = after.LayoutCount - before.LayoutCount;
  const styles = after.RecalcStyleCount - before.RecalcStyleCount;
  t.ok(
    layouts <= 2,
    "e nenhum quadro recalcula o layout (a volta rápida do Resumo corre no compositor)",
    `${layouts} layouts, ${styles} recálculos de estilo`,
  );
  await page.evaluate("window.scrollBy(0, 600)");
  await sleep(400);
  t.ok((await page.evaluate("window.__n1Frames")) > start, "e a rolagem pede quadros");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── as fontes ──────────────────────────────────────────────────────────── */

const FONT_FILE = /\.(woff2?|otf|ttf)(\?|$)/;
/** "SpaceGrotesk_latin-s.p.0o3n….woff2" → "SpaceGrotesk". */
const family = (file) => file.split(/[_.-]/)[0];

async function fonts(page, t) {
  // A Versão CLI, em que a Cascadia Code é a tela inteira, pré-carrega só ela, e
  // só uma vez: primeiro, numa aba que ainda não abriu o site.
  const cli = [];
  const off = page.on("Network.requestWillBeSent", ({ request }) => {
    if (FONT_FILE.test(request.url)) cli.push(request.url.split("/").pop());
  });
  await page.open("/en/terminal");
  await page.waitFor(`document.fonts.status === "loaded"`, "as fontes", 5000);
  await sleep(800);
  off();
  const cliPreloads = await page.evaluate(
    `[...document.querySelectorAll('link[rel="preload"][as="font"]')].map((l) => l.href.split("/").pop())`,
  );
  t.equal([...new Set(cliPreloads.map(family))], ["CascadiaCode"], "/en/terminal: só a Cascadia Code pré-carregada");
  t.equal(cli.map(family), ["CascadiaCode"], "/en/terminal: e só ela baixada, uma vez");
  t.ok(
    await page.evaluate(`document.fonts.check("14px " + getComputedStyle(document.querySelector("[data-terminal-route] *")).fontFamily.split(",")[0])`),
    "/en/terminal: a tela usa a Cascadia Code pré-carregada",
  );
  for (const path of ["/pt-BR", "/en/projects", "/en/career", "/pt-BR/summary"]) {
    const fetched = [];
    const off = page.on("Network.requestWillBeSent", ({ request }) => {
      if (FONT_FILE.test(request.url)) fetched.push(request.url.split("/").pop());
    });
    await site(page, path);
    await page.waitFor(`document.fonts.status === "loaded"`, "as fontes", 5000);
    await sleep(800);
    off();
    const preloaded = await page.evaluate(
      `[...document.querySelectorAll('link[rel="preload"][as="font"]')].map((l) => l.href.split("/").pop())`,
    );
    // A Cascadia Code só desenha rótulos pequenos: chega depois, sem tomar a banda do carro (D28).
    t.equal(
      [...new Set(preloaded.map(family))].sort(),
      ["Anton", "SpaceGrotesk"],
      `${path}: só Anton e Space Grotesk pré-carregadas`,
    );
    t.equal(
      fetched.filter((file) => /hubot|mona|daddy/i.test(file)),
      [],
      `${path}: nenhuma requisição a Hubot Sans, Mona Sans ou DaddyTimeMono`,
    );
    t.equal(fetched.filter((file) => /cascadia/i.test(file)).length, 1, `${path}: a Cascadia Code baixada uma vez, pelos rótulos`);
  }

  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o botão do Rádio ───────────────────────────────────────────────────── */

const FULL = `document.querySelector("[data-radio=full]")`;
const COMPACT = `document.querySelector("[data-radio=compact]")`;
const PING = `getComputedStyle(${FULL}, "::after").animationName`;
const shown = (button) => `${button}.checkVisibility({ visibilityProperty: true, opacityProperty: true })`;

async function radioStill(page, t) {
  await site(page, "/en");
  await page.waitFor(`!!${FULL}`, "o botão do Rádio", 5000);
  t.ok(/ping/.test(await page.evaluate(PING)), "o botão do Rádio pulsa depois da carga", await page.evaluate(PING));

  await site(page, "/en", { motion: "reduce" });
  await page.waitFor(`!!${FULL}`, "o botão do Rádio", 5000);
  t.equal(await page.evaluate(`document.documentElement.getAttribute("data-motion")`), "reduce", "o sistema pede movimento reduzido");
  t.equal(await page.evaluate(PING), "none", "e o botão não pulsa");

  await site(page, "/en");
  await page.waitFor(`!!${FULL}`, "o botão do Rádio", 5000);
  const reduce = JSON.stringify(en.site.n1.chrome.footer.reduce);
  await page.evaluate(`[...document.querySelectorAll("footer button")].find((b) => b.textContent === ${reduce}).click()`);
  t.equal(await page.evaluate(PING), "none", "pelo rodapé, também não");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Os deslocamentos de layout sem toque, clique ou tecla recente, com quem se deslocou. */
const WATCH_SHIFTS = `(() => {
  window.__n1Shifts = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.hadRecentInput) continue;
      const nodes = (entry.sources || []).map((s) => s.node && (s.node.nodeName + " " + (s.node.getAttribute?.("aria-label") || s.node.className || "")));
      window.__n1Shifts.push({ value: entry.value, nodes });
    }
  }).observe({ type: "layout-shift", buffered: true });
})();`;

async function radioWithoutShift(page, t) {
  await site(page, "/en", { before: WATCH_SHIFTS });
  await page.waitFor(`!!${FULL}`, "o botão do Rádio", 5000);
  await sleep(600);
  const from = await page.evaluate("window.__n1Shifts.length");
  t.ok(await page.evaluate(shown(FULL)), "no alto da página, o botão com o nome");
  for (let lap = 1; lap <= 2; lap++) {
    await page.scroll({ to: 640 });
    await sleep(500);
    t.ok(await page.evaluate(`document.documentElement.hasAttribute("data-n1-scrolled") && ${shown(COMPACT)} && !${shown(FULL)}`), `rolado (${lap}): o círculo`);
    await page.scroll({ to: "top" });
    await sleep(500);
    t.ok(await page.evaluate(`${shown(FULL)} && !${shown(COMPACT)}`), `de volta ao alto (${lap}): o botão com o nome`);
  }
  const shifts = (await page.evaluate("window.__n1Shifts")).slice(from);
  const total = shifts.reduce((sum, shift) => sum + shift.value, 0);
  t.equal(Number(total.toFixed(4)), 0, "passar de 48 px e voltar não desloca a página", JSON.stringify(shifts));
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── a impressão ────────────────────────────────────────────────────────── */

async function print(page, t) {
  await site(page, "/en");
  await sleep(400);
  const waiting = await page.evaluate(`document.querySelectorAll('#content [data-enter="ready"]').length`);
  t.ok(waiting > 0, "antes da rolagem, há blocos esperando para entrar", `${waiting}`);
  await page.call("Emulation.setEmulatedMedia", { media: "print" });
  const hidden = await page.evaluate(
    `[...document.querySelectorAll("#content [data-enter]")].filter((el) => getComputedStyle(el).opacity !== "1").map((el) => el.textContent.trim().slice(0, 40))`,
  );
  t.equal(hidden, [], "no papel, todos os blocos aparecem");
  await page.call("Emulation.setEmulatedMedia", { media: "" });
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── a passagem entre páginas ───────────────────────────────────────────── */

async function passage(page, t) {
  await site(page, "/en");
  const seen = await page.evaluate(`(async () => {
    const seen = new Set();
    document.querySelector('footer a[href="/en/career"]').click();
    const end = performance.now() + 1500;
    while (performance.now() < end) {
      for (const animation of document.getAnimations()) {
        const pseudo = animation.effect?.pseudoElement;
        if (pseudo?.startsWith("::view-transition")) seen.add(pseudo);
      }
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return [...seen];
  })()`);
  t.ok(seen.some((pseudo) => !pseudo.includes("(root)")), "a página passa numa transição", seen.join(", "));
  t.equal(seen.filter((pseudo) => pseudo.includes("(root)")), [], "o que não tem nome (o rodapé, o fundo) troca de uma vez");
  t.equal(await page.evaluate("location.pathname"), "/en/career", "e chega à carreira");
  t.equal(page.errors, [], "nenhum erro no console");
}

export function n1Cases() {
  return [
    { name: "n1:orçamento", run: budget },
    { name: "n1:som no clique", run: soundOnClick },
    { name: "n1:home parada", run: still },
    { name: "n1:fontes", run: fonts },
    { name: "n1:rádio parado com movimento reduzido", run: radioStill },
    { name: "n1:rádio sem deslocar a página", run: radioWithoutShift },
    { name: "n1:impressão antes da rolagem", run: print },
    { name: "n1:passagem entre páginas", run: passage },
  ];
}
