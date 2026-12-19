/**
 * Casos do N1 em scripts/e2e-site.mjs (change n1-redesign): o orçamento de
 * JavaScript da home, o som baixado só no clique, a home parada sem quadro do
 * motor nem recálculo de layout, as fontes de cada página e as substitutas
 * quando elas não chegam (o nome da Abertura inteiro), o botão do Rádio
 * (parado com movimento reduzido e sem deslocar a página ao rolar), a
 * impressão antes da rolagem, a passagem entre páginas, a rolagem (de uma vez
 * na carga, suave nos links) e o kit no celular (rótulos, o menos da Stack, a
 * janela aberta do papel).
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

  // As medidas de texto (`--ch-*`, n1.css) são o `ch` da Space Grotesk em em:
  // com ela na página, iguais ao `ch` de cada peso.
  const measures = await page.evaluate(`(() => {
    const root = document.querySelector(".n1-root:not(.n1-island)");
    return [440, 450, 500, 550].map((weight) => {
      const probe = document.createElement("div");
      probe.style.cssText = "position:absolute;visibility:hidden;font-family:var(--face-text);font-size:1000px;font-weight:" + weight;
      root.append(probe);
      probe.style.width = "100ch";
      const ch = parseFloat(getComputedStyle(probe).width);
      probe.style.width = "calc(100 * var(--ch-" + weight + "))";
      const token = parseFloat(getComputedStyle(probe).width);
      probe.remove();
      return [weight, ch, token];
    });
  })()`);
  for (const [weight, ch, token] of measures) {
    t.ok(Math.abs(token / ch - 1) < 0.0002, `--ch-${weight} é o ch da Space Grotesk ${weight}`, `${token} px para ${ch} px`);
  }

  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── sem as fontes: as substitutas ──────────────────────────────────────── */

/** Os nomes que as substitutas do Anton pedem ao sistema (`local()` em n1.css). */
const ANTON_LOCAL = (() => {
  const css = readFileSync(new URL("../src/app/n1.css", import.meta.url), "utf8");
  const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, body]) => body);
  return faces
    .filter((body) => /font-family:\s*"Anton[^"]*Fallback"/.test(body))
    .flatMap((body) => [...body.matchAll(/local\("([^"]+)"\)/g)].map(([, name]) => name));
})();

/** Soma dos deslocamentos de layout desde antes de qualquer script da página. */
const COUNT_SHIFTS = `window.__n1Shift = 0;
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__n1Shift += entry.value;
}).observe({ type: "layout-shift", buffered: true });`;

/** O nome da Abertura: caixa, linhas e o que passa dela ou da tela. */
const NAME = `(() => {
  const h1 = document.getElementById("start-title");
  const box = h1.getBoundingClientRect();
  const range = document.createRange();
  const tops = new Set();
  let left = Infinity, right = -Infinity;
  const walker = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (!text.textContent.trim()) continue;
    range.selectNodeContents(text);
    for (const r of range.getClientRects()) {
      if (r.width < 1) continue;
      tops.add(Math.round(r.top));
      left = Math.min(left, r.left);
      right = Math.max(right, r.right);
    }
  }
  return {
    scroll: h1.scrollWidth, client: h1.clientWidth,
    lines: [...h1.children].map((line) => [line.scrollWidth, line.clientWidth]),
    box: [Math.round(box.left), Math.round(box.right)], text: [Math.round(left), Math.round(right)],
    view: document.documentElement.clientWidth, rows: tops.size,
  };
})()`;

const SIZES = [[320, 640, 1], [1440, 900, 2]];

/** As faces do sistema que desenham o nome da Abertura. */
async function nameFaces(page) {
  await page.call("DOM.enable", {});
  await page.call("CSS.enable", {});
  const { root } = await page.call("DOM.getDocument", { depth: 0 });
  const { nodeId } = await page.call("DOM.querySelector", { nodeId: root.nodeId, selector: "#start-title b" });
  const { fonts } = await page.call("CSS.getPlatformFontsForNode", { nodeId });
  return fonts;
}

async function fallbackFaces(page, t) {
  // Primeiro com as fontes: a largura do nome no Anton.
  const anton = {};
  for (const [width, height] of SIZES) {
    await page.density(1, { width, height });
    for (const path of ["/en", "/pt-BR"]) {
      await site(page, path);
      await page.waitFor(`document.fonts.status === "loaded"`, "as fontes", 5000);
      const fonts = await nameFaces(page);
      t.ok(fonts.length > 0 && fonts.every((f) => f.familyName === "Anton"), `${path} em ${width}: com as fontes, o nome no Anton`, fonts.map((f) => f.familyName).join(", "));
      const name = await page.evaluate(NAME);
      anton[`${path} ${width}`] = name.text[1] - name.text[0];
    }
  }
  // Depois sem elas, o que o Chrome faz quando a fonte não chega a tempo da
  // primeira pintura (`display: optional`): a página inteira na substituta.
  await page.call("Network.setBlockedURLs", { urls: ["*Anton*", "*SpaceGrotesk*"] });
  for (const [width, height, rows] of SIZES) {
    await page.density(1, { width, height });
    for (const path of ["/en", "/pt-BR"]) {
      const at = `${path} em ${width}`;
      await site(page, path, { before: COUNT_SHIFTS });
      await page.waitFor(`document.fonts.status === "loaded"`, "as fontes", 5000);
      await sleep(600);
      const web = await page.evaluate(
        `[...document.fonts].filter((f) => f.family === "anton" || f.family === "space").map((f) => f.status)`,
      );
      t.ok(web.length === 2 && web.every((status) => status === "error"), `${at}: o Anton e a Space Grotesk não chegam`, web.join(", "));
      const fonts = await nameFaces(page);
      t.ok(
        fonts.length > 0 && fonts.every((f) => ANTON_LOCAL.includes(f.familyName) || ANTON_LOCAL.includes(f.postScriptName)),
        `${at}: o nome é desenhado por uma substituta do Anton`,
        fonts.map((f) => `${f.familyName} (${f.postScriptName})`).join(", "),
      );
      const name = await page.evaluate(NAME);
      const detail = JSON.stringify(name);
      t.ok(name.scroll <= name.client && name.lines.every(([scroll, client]) => scroll <= client + 1), `${at}: nada do nome passa da caixa`, detail);
      t.ok(name.box[0] >= 0 && name.box[1] <= name.view, `${at}: a caixa do nome está dentro da tela`, detail);
      t.ok(name.text[0] >= name.box[0] - 1 && name.text[1] <= name.box[1] + 1, `${at}: e as letras dentro da caixa`, detail);
      t.equal(name.rows, rows, `${at}: o nome em ${rows === 1 ? "uma linha" : "duas linhas"}, como com o Anton`);
      const wide = (name.text[1] - name.text[0]) / anton[`${path} ${width}`];
      t.ok(Math.abs(wide - 1) < 0.03, `${at}: e da largura que tem no Anton`, `${(wide * 100).toFixed(1)}% dela`);
      t.equal(await page.evaluate("window.__n1Shift"), 0, `${at}: nada se desloca (CLS 0)`);
    }
  }
  t.equal(page.errors.filter((error) => !/\.woff2|ERR_BLOCKED_BY_CLIENT/.test(error)), [], "nenhum erro no console além das fontes bloqueadas");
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

/* ── a rolagem: de uma vez na carga, suave nos links ────────────────────── */

/** Anota `scrollY` a cada quadro, desde antes dos scripts da página. */
const SAMPLE_SCROLL = `(() => {
  window.__n1ScrollY = [];
  const tick = () => {
    window.__n1ScrollY.push(Math.round(scrollY));
    if (window.__n1ScrollY.length < 300) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();`;

/** As posições por que a página passa até 1,5 s depois de clicar no link. */
const glide = (href) => `(async () => {
  const seen = [];
  document.querySelector(${JSON.stringify(`header a[href="${href}"]`)}).click();
  const end = performance.now() + 1500;
  while (performance.now() < end) {
    seen.push(Math.round(scrollY));
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  return [...new Set(seen)];
})()`;

async function scrolling(page, t) {
  await site(page, "/en");
  await page.waitFor(`document.documentElement.hasAttribute("data-n1-smooth")`, "a página carregar", 5000);
  const passed = await page.evaluate(glide("/en#method"));
  t.ok(passed.length > 10 && passed.at(-1) > 2000, "carregada, um link para uma seção rola suave até ela", `${passed.length} posições`);

  // Recarregada no meio da página, o navegador a devolve onde estava, de uma vez.
  await page.evaluate(`history.replaceState(null, "", "/en"); scrollTo({ top: 2400, behavior: "instant" })`);
  await sleep(300);
  await page.beforeLoad(SAMPLE_SCROLL);
  await page.reload();
  await sleep(1200);
  const reloaded = [...new Set(await page.evaluate("window.__n1ScrollY"))];
  t.equal(reloaded.filter((y) => y !== 0), [2400], "recarregada no meio, volta à posição sem deslizar do topo", reloaded.slice(0, 8).join(", "));

  // Aberta numa seção, chega a ela de uma vez.
  await page.evaluate(`history.replaceState(null, "", "/en#method")`);
  await page.reload();
  await sleep(1200);
  const anchored = [...new Set(await page.evaluate("window.__n1ScrollY"))].filter((y) => y !== 0);
  t.equal(anchored.length, 1, "aberta numa seção, chega a ela sem deslizar", anchored.slice(0, 8).join(", "));

  // De volta de um projeto pelo botão do navegador: a lista volta aonde estava
  // de uma vez, e nada dela entra de novo.
  await site(page, "/en/projects");
  await page.waitFor(`document.documentElement.hasAttribute("data-n1-smooth")`, "a lista carregar", 5000);
  await page.evaluate(`scrollTo({ top: 1400, behavior: "instant" })`);
  await sleep(400);
  await page.evaluate(`document.querySelector('#content ul a[href^="/en/projects/"]').click()`);
  await page.waitFor(`location.pathname.startsWith("/en/projects/") && !!document.querySelector("main#content h1")`, "o projeto", 8000);
  await sleep(600);
  const back = await page.evaluate(`(async () => {
    const seen = [];
    history.back();
    const end = performance.now() + 1500;
    while (performance.now() < end) {
      if (location.pathname === "/en/projects") seen.push(Math.round(scrollY));
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return { seen: [...new Set(seen)], ready: document.querySelectorAll('#content [data-enter="ready"]').length };
  })()`);
  t.ok(back.seen.filter((y) => y !== 0).length <= 2, "de volta de um projeto, a lista volta à posição sem deslizar", back.seen.slice(0, 8).join(", "));
  t.equal(back.ready, 0, "e nada da lista entra de novo");

  await site(page, "/en", { motion: "reduce" });
  await page.waitFor(`document.documentElement.hasAttribute("data-n1-smooth")`, "a página carregar", 5000);
  t.equal(await page.evaluate(`getComputedStyle(document.documentElement).scrollBehavior`), "auto", "com movimento reduzido, nada rola suave");
  const still = await page.evaluate(glide("/en#method"));
  t.ok(still.filter((y) => y !== 0).length === 1, "e o link chega à seção de uma vez", still.join(", "));
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o kit no celular e as janelas no papel ─────────────────────────────── */

async function kitOnPhone(page, t) {
  await page.density(1, { width: 390, height: 844 });
  await site(page, "/en");
  // O rótulo das seções, como no protótipo até 760 px: 10 px, 0,065em, 19 px até o título.
  const kickers = await page.evaluate(`[...document.querySelectorAll("#content section > div > p:first-child, #content section > p:first-child")]
    .filter((p) => p.nextElementSibling?.matches("h2"))
    .map((p) => { const s = getComputedStyle(p); return [p.closest("section").id, s.letterSpacing, s.marginBottom].join(" "); })`);
  t.ok(kickers.length >= 3, "os rótulos das seções", kickers.join("; "));
  t.equal(kickers.filter((k) => !k.endsWith(" 0.65px 19px")), [], "todos com o espaçamento e a margem do protótipo");

  // A Stack: a área aberta mostra um menos; as fechadas, o mais.
  const icons = await page.evaluate(`[...document.querySelectorAll("#stack summary [data-icon=plus]")].map((icon) => {
    const s = getComputedStyle(icon);
    return [icon.closest("details").open, s.clipPath, s.transform].join(" ");
  })`);
  t.equal(icons, ["true inset(46% 0px) none", "false inset(0px) none", "false inset(0px) none", "false inset(0px) none"], "a Stack com um menos na área aberta");

  // A janela do visor ampliado, aberta da garagem, que é papel: a superfície escura.
  await page.evaluate(`document.getElementById("projects").scrollIntoView({ behavior: "instant" })`);
  await sleep(800);
  await page.click("#projects ul > li:nth-child(1) button");
  await page.waitFor(`!!document.querySelector("#projects [data-demo-root]")`, "o app abrir", 8000);
  await sleep(600);
  await page.click('#projects [aria-haspopup="dialog"]');
  await page.waitFor(`!!document.querySelector("dialog[open] [data-demo-root]")`, "a janela abrir", 8000);
  const window = await page.evaluate(`(() => {
    const dialog = document.querySelector("dialog[open]");
    const s = getComputedStyle(dialog);
    return { paper: !!dialog.closest('[data-surface="paper"]'), text: s.getPropertyValue("--text"), focus: s.getPropertyValue("--focus"), scheme: s.colorScheme, color: s.color };
  })()`);
  t.equal(window, { paper: true, text: "#f6f6f2", focus: "#3bcdb3", scheme: "dark", color: "rgb(246, 246, 242)" }, "a janela aberta do papel tem as cores da superfície escura");
  t.equal(page.errors, [], "nenhum erro no console");
}

export function n1Cases() {
  return [
    { name: "n1:orçamento", run: budget },
    { name: "n1:som no clique", run: soundOnClick },
    { name: "n1:home parada", run: still },
    { name: "n1:fontes", run: fonts },
    { name: "n1:fontes substitutas", run: fallbackFaces },
    { name: "n1:rádio parado com movimento reduzido", run: radioStill },
    { name: "n1:rádio sem deslocar a página", run: radioWithoutShift },
    { name: "n1:impressão antes da rolagem", run: print },
    { name: "n1:passagem entre páginas", run: passage },
    { name: "n1:rolagem", run: scrolling },
    { name: "n1:kit no celular", run: kitOnPhone },
  ];
}
