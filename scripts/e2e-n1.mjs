/**
 * Casos do N1 em scripts/e2e-site.mjs (change n1-redesign): o orçamento de
 * JavaScript da home, o som baixado só no clique, a home parada sem quadro do
 * motor nem recálculo de layout, as fontes de cada página, as substitutas
 * quando elas não chegam e quando chegam tarde (o nome da Abertura inteiro),
 * o CSS em linha na carga e depois das navegações (D29), o botão do Rádio
 * (parado com movimento reduzido e sem deslocar a página ao rolar), a
 * impressão antes da rolagem, a passagem entre páginas, a rolagem (de uma vez
 * na carga, suave nos links), a linha da passagem, a mesma na garagem e em
 * Como trabalho (D36), e o kit no celular (rótulos, o menos da Stack, a
 * janela aberta do papel).
 *
 *   node scripts/e2e-site.mjs --only "n1:fontes atrasadas"
 *   node scripts/e2e-site.mjs --only "n1:css em linha"
 *
 * `n1:fontes atrasadas` escolhe as próprias viewports (390×844 e 1440×900) e
 * segura os dois arquivos por 1,5 s e por 4 s com o domínio Fetch do CDP:
 * leva cerca de 35 s. `n1:fontes atrasadas nas páginas` segura os dois por
 * 1,5 s nas páginas internas, de 320 a 430 px, nos dois idiomas: cerca de
 * 3 min. Os dois só medem contra um build de produção (`next start`): o
 * `next dev` não põe o CSS em linha.
 *
 * O orçamento lê o .next/build-manifest.json deste checkout: vale contra o
 * `pnpm start` daqui. O JavaScript que ele soma não muda com o CSS em linha
 * (o CSS vai no HTML e no payload RSC, que é HTML, não arquivo de script).
 */
import { existsSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { arrive, ready, site } from "./e2e-chrome.mjs";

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

  // A célula do velocímetro é o "0" do Anton em em, não `1ch` (race.module.css):
  // com o Anton na página, as duas larguras batem. Isso vale também com
  // `width: 1ch`, então a largura escrita é lida das regras (CSSOM): um `ch`
  // segura o Anton invisível até o arquivo chegar (n1:fontes atrasadas).
  await site(page, "/en");
  await page.waitFor(`document.fonts.status === "loaded"`, "as fontes", 5000);
  const cell = await page.evaluate(`(() => {
    const speed = document.querySelector("[data-race=speed]");
    const digit = speed.querySelector("span");
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;display:inline-block;width:1ch";
    speed.append(probe);
    const out = [parseFloat(getComputedStyle(digit).width), parseFloat(getComputedStyle(probe).width)];
    probe.remove();
    // Toda regra que escreve a largura da célula, em qualquer @media.
    const widths = [];
    const matches = (selector) => { try { return digit.matches(selector); } catch { return false; } };
    const walk = (rules) => {
      for (const rule of rules) {
        if (rule.cssRules?.length && !rule.selectorText) walk(rule.cssRules);
        else if (rule.selectorText && rule.style?.width && matches(rule.selectorText)) widths.push(rule.style.width);
      }
    };
    for (const sheet of document.styleSheets) walk(sheet.cssRules);
    return { out, widths };
  })()`);
  t.ok(Math.abs(cell.out[0] / cell.out[1] - 1) < 0.001, "a célula do velocímetro tem o ch do Anton", `${cell.out[0]} px para ${cell.out[1]} px`);
  t.ok(cell.widths.length > 0 && cell.widths.every((width) => !/\dch\b/.test(width)), "e a largura dela é escrita em em, não em ch", cell.widths.join(", "));

  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── sem as fontes: as substitutas ──────────────────────────────────────── */

/** Os nomes que as substitutas de uma face pedem ao sistema (`local()` em n1.css). */
const localNames = (family) => {
  const css = readFileSync(new URL("../src/app/n1.css", import.meta.url), "utf8");
  const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, body]) => body);
  return faces
    .filter((body) => new RegExp(`font-family:\\s*"${family}[^"]*Fallback"`).test(body))
    .flatMap((body) => [...body.matchAll(/local\("([^"]+)"\)/g)].map(([, name]) => name));
};
const ANTON_LOCAL = localNames("Anton");
const SPACE_LOCAL = localNames("Space Grotesk");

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

/** As faces do sistema que desenham um elemento: por padrão, o nome da Abertura. */
async function nameFaces(page, selector = "#start-title b") {
  await page.call("DOM.enable", {});
  await page.call("CSS.enable", {});
  const { root } = await page.call("DOM.getDocument", { depth: 0 });
  const { nodeId } = await page.call("DOM.querySelector", { nodeId: root.nodeId, selector });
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
  // Depois sem elas: um arquivo que falha encerra na hora o bloqueio do
  // `display: block`, e a página inteira se desenha na substituta.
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

/* ── as fontes atrasadas ────────────────────────────────────────────────── */

/** Os dois arquivos do N1, que `n1:fontes atrasadas` segura (domínio Fetch do CDP). */
const FACE_FILES = ["*Anton_latin*", "*SpaceGrotesk_latin*"];

/** O texto de apoio da Abertura, na Space Grotesk. */
const LEAD = "[data-race=lead]";

/**
 * Desde antes de qualquer script: os deslocamentos de layout, o instante em
 * que cada face chega e, a cada 50 ms, o nome da Abertura (caixa, linhas, letras).
 */
const WATCH_LATE = `${COUNT_SHIFTS}
window.__n1Arrived = {};
document.fonts.addEventListener("loadingdone", (event) => {
  for (const face of event.fontfaces) window.__n1Arrived[face.family] ??= performance.now();
});
window.__n1Names = [];
const __n1Watch = setInterval(() => {
  if (!document.getElementById("start-title")) return;
  window.__n1Names.push({ at: performance.now(), name: ${NAME} });
  if (window.__n1Names.length >= 240) clearInterval(__n1Watch);
}, 50);`;

/** O nome inteiro: nada passa da caixa, a caixa está na tela e as letras na caixa. */
const whole = (name) =>
  name.scroll <= name.client &&
  name.lines.every(([scroll, client]) => scroll <= client + 1) &&
  name.box[0] >= 0 &&
  name.box[1] <= name.view &&
  name.text[0] >= name.box[0] - 1 &&
  name.text[1] <= name.box[1] + 1;

/** Fração dos pixels de cada captura que são tinta clara (o texto claro sobre o escuro). */
const inks = (page, shots) =>
  page.evaluate(`(async () => {
    const out = [];
    for (const data of ${JSON.stringify(shots.map((shot) => shot.toString("base64")))}) {
      const img = await createImageBitmap(await (await fetch("data:image/png;base64," + data)).blob());
      const g = new OffscreenCanvas(img.width, img.height).getContext("2d");
      g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, img.width, img.height).data;
      let ink = 0;
      for (let i = 0; i < px.length; i += 4) if (Math.min(px[i], px[i + 1], px[i + 2]) > 150) ink++;
      out.push(ink / (px.length / 4));
    }
    return out;
  })()`);

const BOX = (selector) =>
  `(() => { const r = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect(); return r && r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, width: r.width, height: r.height } : null; })()`;

/**
 * O que o visitante vê quando o Anton e a Space Grotesk demoram (D29,
 * `display: block`): os dois arquivos seguros por 1,5 s, dentro do bloqueio
 * do Chrome (cerca de 3 s), e por 4 s, depois dele. A cada ~200 ms da carga,
 * a face que desenha o nome e o texto de apoio e uma captura de cada um.
 *
 * - Na carga inteira, o CLS fica em até 0,001 (a spec pede que nada se
 *   desloque; o que sobra é o topo, ver "Revisão" do D29 em design.md) e o
 *   nome nunca é cortado: cabe na caixa, e a caixa na tela, em toda amostra.
 * - Com 1,5 s, o nome espera o Anton e o texto de apoio a Space Grotesk:
 *   invisíveis até elas chegarem, sem passar pela substituta.
 * - Com 4 s, os dois aparecem numa substituta antes de os arquivos chegarem,
 *   e até 3,7 s (o bloqueio dura cerca de 3 s desde o pedido): uma face que
 *   ficasse no bloqueio até o arquivo chegar, como com um `ch`, reprova.
 *   Depois, os dois trocam para o Anton e a Space Grotesk.
 */
async function lateFaces(page, t) {
  let held = 0;
  const off = page.on("Fetch.requestPaused", ({ requestId }) => {
    setTimeout(() => page.call("Fetch.continueRequest", { requestId }).catch(() => {}), held);
  });
  await page.call("Network.setCacheDisabled", { cacheDisabled: true });
  await page.call("Fetch.enable", { patterns: FACE_FILES.map((urlPattern) => ({ urlPattern, requestStage: "Request" })) });
  await page.prefer({ scheme: "dark" });
  const { identifier } = await page.beforeLoad(WATCH_LATE);
  for (const delay of [1500, 4000]) {
    for (const [width, height] of [[390, 844], [1440, 900]]) {
      await page.density(1, { width, height });
      for (const path of ["/en", "/pt-BR"]) {
        const at = `${path} em ${width}, fontes com ${delay / 1000} s`.replace(".", ",");
        held = delay;
        await page.open(path, { until: "dom" });
        const samples = [];
        const deadline = Date.now() + delay + 4000;
        while (Date.now() < deadline) {
          const state = await page.evaluate(`({ at: performance.now(), arrived: window.__n1Arrived, name: ${BOX("#start-title")}, lead: ${BOX(LEAD)} })`);
          if (state.name && state.lead) {
            const faces = (await nameFaces(page)).map((f) => f.familyName);
            const leadFaces = (await nameFaces(page, LEAD)).map((f) => f.familyName);
            const shot = await page.screenshot({ clip: state.name });
            const leadShot = await page.screenshot({ clip: state.lead });
            // A amostra vale do começo da leitura ao fim da captura.
            samples.push({ at: state.at, until: await page.evaluate("performance.now()"), faces, leadFaces, shot, leadShot });
          }
          const { anton, space } = state.arrived;
          if (anton && space && state.at > Math.max(anton, space) + 800) break;
          await sleep(60);
        }
        const arrived = await page.evaluate("window.__n1Arrived");
        const anton = arrived.anton ?? null;
        const space = arrived.space ?? null;
        const names = await page.evaluate("window.__n1Names");
        const shift = await page.evaluate("window.__n1Shift");
        const share = await inks(page, samples.flatMap((sample) => [sample.shot, sample.leadShot]));
        samples.forEach((sample, i) => {
          sample.ink = share[2 * i];
          sample.leadInk = share[2 * i + 1];
        });

        t.ok(anton !== null && anton >= delay - 50, `${at}: o Anton chega depois do atraso`, `${anton === null ? "não chegou" : Math.round(anton) + " ms"}`);
        t.ok(space !== null && space >= delay - 50, `${at}: a Space Grotesk chega depois do atraso`, `${space === null ? "não chegou" : Math.round(space) + " ms"}`);
        t.ok(shift <= 0.001, `${at}: CLS da carga até 0,001`, `${shift.toFixed(4)}`);
        const cut = names.filter(({ name }) => !whole(name));
        t.ok(names.length > 20 && cut.length === 0, `${at}: o nome nunca é cortado`, `${cut.length} de ${names.length} amostras: ${JSON.stringify(cut[0] ?? null)}`);

        // O nome: a tinta dele na captura. O texto de apoio, mais fino e sobre
        // a cena, entre a tinta mínima da carga e a dele já na Space Grotesk.
        const beforeAnton = samples.filter((sample) => anton === null || sample.until < anton - 20);
        const afterAnton = samples.filter((sample) => anton !== null && sample.at > anton + 300);
        const beforeSpace = samples.filter((sample) => space === null || sample.until < space - 20);
        const afterSpace = samples.filter((sample) => space !== null && sample.at > space + 300);
        const floor = Math.min(...samples.map((sample) => sample.leadInk));
        const full = afterSpace.length ? Math.min(...afterSpace.map((sample) => sample.leadInk)) : floor;
        const seen = (sample) => sample.ink > 0.05;
        const leadSeen = (sample) => sample.leadInk > floor + 0.5 * (full - floor);
        const leadHidden = (sample) => sample.leadInk < floor + 0.1 * (full - floor);
        const all = (faces, names) => faces.length > 0 && faces.every((family) => names.includes(family));
        const describe = (list, ink = "ink", faces = "faces") =>
          list.map((sample) => `${Math.round(sample.at)} ms ${sample[faces].join("+")} ${(sample[ink] * 100).toFixed(1)}%`).join("; ");
        t.ok(full - floor > 0.01, `${at}: a captura distingue o texto de apoio desenhado do invisível`, `${(floor * 100).toFixed(1)}% e ${(full * 100).toFixed(1)}%`);
        if (delay < 3000) {
          t.ok(beforeAnton.length > 3 && beforeAnton.every((sample) => sample.ink < 0.005), `${at}: o nome espera o Anton, sem passar pela substituta`, describe(beforeAnton.filter((sample) => sample.ink >= 0.005)) || `${beforeAnton.length} amostras antes`);
          t.ok(beforeSpace.length > 3 && beforeSpace.every(leadHidden), `${at}: o texto de apoio espera a Space Grotesk, sem passar pela substituta`, describe(beforeSpace.filter((sample) => !leadHidden(sample)), "leadInk", "leadFaces") || `${beforeSpace.length} amostras antes`);
        } else {
          const early = beforeAnton.filter((sample) => all(sample.faces, ANTON_LOCAL) && seen(sample));
          t.ok(early.length > 0, `${at}: antes de o Anton chegar, o nome aparece numa substituta dele`, describe(beforeAnton.slice(-6)));
          t.ok(early.some((sample) => sample.until <= 3700), `${at}: e aparece até 3,7 s, quando o bloqueio acaba`, describe(early.slice(0, 2)) || "nunca");
          const leadEarly = beforeSpace.filter((sample) => all(sample.leadFaces, SPACE_LOCAL) && leadSeen(sample));
          t.ok(leadEarly.length > 0, `${at}: antes de a Space Grotesk chegar, o texto de apoio aparece numa substituta dela`, describe(beforeSpace.slice(-6), "leadInk", "leadFaces"));
          t.ok(leadEarly.some((sample) => sample.until <= 3700), `${at}: e aparece até 3,7 s`, describe(leadEarly.slice(0, 2), "leadInk", "leadFaces") || "nunca");
        }
        t.ok(
          afterAnton.length > 0 && afterAnton.every((sample) => all(sample.faces, ["Anton"]) && seen(sample)),
          `${at}: depois, o nome no Anton`,
          describe(afterAnton),
        );
        t.ok(
          // A face variável se diz pela instância: "Space Grotesk Light".
          afterSpace.length > 0 && afterSpace.every((sample) => sample.leadFaces.length > 0 && sample.leadFaces.every((family) => family.startsWith("Space Grotesk"))),
          `${at}: e o texto de apoio na Space Grotesk`,
          describe(afterSpace, "leadInk", "leadFaces"),
        );
      }
    }
  }
  await page.call("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  await page.call("Fetch.disable");
  off();
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── as fontes atrasadas nas páginas internas ───────────────────────────── */

/** As páginas internas de `n1:fontes atrasadas nas páginas`, e as larguras de celular. */
const LATE_PAGES = ["/career", "/career/nectar-crm", "/projects", "/projects/remote-harness", "/summary", "/links"];
const PHONES = [320, 360, 375, 390, 412, 430];

/**
 * Desde antes de qualquer script: cada deslocamento com quem se deslocou
 * (só os que já estavam à vista), o instante em que cada face chega e, a cada
 * 50 ms, a altura do texto de apoio da capa.
 */
const WATCH_PAGE = `window.__n1Shifts = [];
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (entry.hadRecentInput) continue;
    window.__n1Shifts.push({
      value: entry.value,
      sources: (entry.sources || [])
        .filter((s) => s.previousRect.width > 0 && s.previousRect.height > 0)
        .map((s) => ({
          node: s.node ? s.node.nodeName + " " + JSON.stringify((s.node.textContent || "").trim().slice(0, 24)) : "?",
          dx: Math.round(s.currentRect.x - s.previousRect.x),
          dy: Math.round(s.currentRect.y - s.previousRect.y),
        })),
    });
  }
}).observe({ type: "layout-shift", buffered: true });
window.__n1Arrived = {};
document.fonts.addEventListener("loadingdone", (event) => {
  for (const face of event.fontfaces) window.__n1Arrived[face.family] ??= performance.now();
});
window.__n1Lead = [];
const __n1LeadWatch = setInterval(() => {
  const lead = document.querySelector("main#content .lead");
  if (lead) window.__n1Lead.push(lead.getBoundingClientRect().height);
  if (window.__n1Lead.length >= 200) clearInterval(__n1LeadWatch);
}, 50);`;

/**
 * As páginas internas com o Anton e a Space Grotesk seguros por 1,5 s (D29),
 * na largura dos celulares, nos dois idiomas: a primeira pintura vem antes das
 * fontes, com o layout nas substitutas, e o que se vê não pode se mover
 * quando elas chegam. Os botões da capa, um abaixo do outro no celular, e os
 * números, da largura que têm no Anton, não se movem.
 *
 * O texto de apoio da capa às vezes quebra em outro número de linhas na
 * substituta: a largura total bate, a de cada palavra não (design.md,
 * "Fontes substitutas"). Quando isso acontece, o que vem abaixo dele sobe ou
 * desce uma linha quando a Space Grotesk chega, o que a spec ("Tipografia
 * legível") aceita só para ele (D30 da n1-redesign). O caso então confere que
 * só isso se move, pela diferença de altura do texto, e nada de lado.
 */
async function lateFacesPages(page, t) {
  const delay = 1500;
  const off = page.on("Fetch.requestPaused", ({ requestId }) => {
    setTimeout(() => page.call("Fetch.continueRequest", { requestId }).catch(() => {}), delay);
  });
  await page.call("Network.setCacheDisabled", { cacheDisabled: true });
  await page.call("Fetch.enable", { patterns: FACE_FILES.map((urlPattern) => ({ urlPattern, requestStage: "Request" })) });
  await page.prefer({ scheme: "dark" });
  const { identifier } = await page.beforeLoad(WATCH_PAGE);
  let reflowed = 0;
  for (const width of PHONES) {
    await page.density(1, { width, height: 844 });
    for (const lang of ["en", "pt-BR"]) {
      for (const tail of LATE_PAGES) {
        const path = `/${lang}${tail}`;
        const at = `${path} em ${width}`;
        await page.open(path, { until: "dom" });
        const deadline = Date.now() + delay + 6000;
        for (;;) {
          const { faces, now } = await page.evaluate(`({ faces: window.__n1Arrived, now: performance.now() })`);
          if ((faces.anton && faces.space && now > Math.max(faces.anton, faces.space) + 900) || Date.now() > deadline) break;
          await sleep(100);
        }
        const { arrived, shifts, lead } = await page.evaluate(`({ arrived: window.__n1Arrived, shifts: window.__n1Shifts, lead: window.__n1Lead })`);
        t.ok(arrived.anton >= delay - 50 && arrived.space >= delay - 50, `${at}: as duas fontes chegam depois do atraso`, JSON.stringify(arrived));
        const total = shifts.reduce((sum, shift) => sum + shift.value, 0);
        const sources = shifts.flatMap((shift) => shift.sources).filter((s) => s.dx !== 0 || s.dy !== 0);
        const detail = `CLS ${total.toFixed(4)}: ${sources.map((s) => `${s.node} dx ${s.dx} dy ${s.dy}`).join("; ")}`;
        const drawn = lead.filter((height) => height > 0);
        const change = drawn.length ? Math.round(drawn.at(-1) - drawn[0]) : 0;
        if (change === 0) {
          t.ok(total <= 0.001, `${at}: nada se desloca quando as fontes chegam (CLS até 0,001)`, detail);
        } else {
          reflowed++;
          t.ok(
            sources.every((s) => s.dx === 0 && Math.abs(s.dy - change) <= 1),
            `${at}: o texto de apoio muda de altura (${change} px) quando a Space Grotesk chega, como a spec aceita (D30); só o que vem abaixo dele se move, por essa altura`,
            detail,
          );
        }
      }
    }
  }
  t.ok(true, `o texto de apoio mudou de altura em ${reflowed} das ${PHONES.length * 2 * LATE_PAGES.length} cargas`);
  await page.call("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  await page.call("Fetch.disable");
  off();
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o CSS em linha ─────────────────────────────────────────────────────── */

/**
 * O CSS de um documento recém-carregado (D29, `experimental.inlineCss`):
 * nenhuma folha que segure a primeira pintura (`renderBlockingStatus`, que o
 * Chrome anota em cada recurso), o CSS do Next em `<style>` e os tokens do N1
 * em vigor no `.n1-root` da página.
 */
const FIRST_CSS = `(() => {
  const root = document.querySelector(".n1-root:not(.n1-island)");
  const inline = [...document.querySelectorAll("style[data-precedence]")];
  const tokens = root && getComputedStyle(root);
  return {
    links: document.querySelectorAll('link[rel="stylesheet"]').length,
    blocking: performance.getEntriesByType("resource").filter((r) => r.renderBlockingStatus === "blocking").map((r) => new URL(r.name).pathname),
    inline: inline.length,
    bytes: inline.reduce((n, style) => n + style.textContent.length, 0),
    face: tokens ? tokens.getPropertyValue("--face-display").trim() : null,
    text: tokens ? tokens.getPropertyValue("--text").trim() : null,
    title: document.querySelector("main#content h1") && getComputedStyle(document.querySelector("main#content h1")).fontFamily,
    body: getComputedStyle(document.body).backgroundColor,
  };
})()`;

/**
 * O que se vê de uma página, em estilos que não animam (sem `opacity` e
 * `transform`, que a entrada dos blocos mexe): igual numa carga e depois de
 * chegar pelo roteador, que traz o CSS que falta à página nova em `<style>`,
 * da carga útil do RSC, ou em folhas.
 */
const LOOK = `(() => {
  const TEXT = ["font-family", "font-size", "font-weight", "line-height", "letter-spacing", "text-transform", "color"];
  const BOX = ["display", "position", "background-color", "padding-top", "padding-left", "border-top-width", "grid-template-columns", "column-gap"];
  const read = (el, props) => (el ? props.map((p) => getComputedStyle(el).getPropertyValue(p).trim()).join(" | ") : null);
  const main = document.querySelector("main#content");
  return {
    page: read(main, [...TEXT, ...BOX, "--face-display", "--text", "--head"]),
    title: read(main?.querySelector("h1"), [...TEXT, ...BOX]),
    section: read(main?.querySelector("section"), BOX),
    paragraph: read(main?.querySelector("p"), TEXT),
    link: read(main?.querySelector("a"), [...TEXT, "display"]),
    list: read(main?.querySelector("ul"), BOX),
    item: read(main?.querySelector("li"), [...TEXT, ...BOX]),
    top: read(document.querySelector("header"), BOX),
    foot: read(document.querySelector("footer"), [...BOX, "color"]),
    document: read(document.body, ["background-color", "color"]),
  };
})()`;

/** As chaves de dois retratos que diferem, com os dois valores. */
const differences = (got, want) =>
  Object.keys(want)
    .filter((key) => got[key] !== want[key])
    .map((key) => `${key}: ${got[key]} ≠ ${want[key]}`)
    .join("; ");

/**
 * Os arquivos de CSS que o documento tem: os de cada `<style>` (o Next os
 * lista em `data-href`) e os das folhas carregadas; as folhas ainda sem
 * carregar, e as respostas de CSS fora de 200.
 */
const CSS_FILES = `(() => {
  const links = [...document.querySelectorAll('link[rel="stylesheet"]')];
  return {
    inline: [...document.querySelectorAll("style[data-precedence][data-href]")].flatMap((style) => style.dataset.href.split(" ")),
    linked: links.filter((link) => link.sheet).map((link) => new URL(link.href).pathname),
    unloaded: links.filter((link) => !link.sheet).map((link) => link.href),
    failed: performance.getEntriesByType("resource").filter((r) => new URL(r.name).pathname.endsWith(".css") && r.responseStatus && r.responseStatus !== 200).map((r) => r.name),
  };
})()`;

async function look(page) {
  await page.waitFor(`document.fonts.status === "loaded"`, "as fontes", 5000);
  await sleep(400);
  return page.evaluate(LOOK);
}

async function inlineCss(page, t) {
  // Uma carga de cada tipo de página do site, nos dois idiomas.
  for (const path of ["/en", "/pt-BR/projects", "/en/projects/remote-harness", "/pt-BR/career", "/en/career/nectar-crm", "/en/summary", "/pt-BR/blog", "/en/links"]) {
    await site(page, path);
    const first = await page.evaluate(FIRST_CSS);
    const html = await (await fetch(new URL(path, await page.evaluate("location.origin")))).text();
    t.equal((html.match(/<link[^>]*rel="stylesheet"/g) ?? []).length, 0, `${path}: o HTML não traz folha de estilo`);
    t.ok(/<style data-precedence="next"/.test(html), `${path}: traz o CSS em <style>`);
    t.equal([first.links, first.blocking], [0, []], `${path}: nada segura a primeira pintura`);
    t.ok(first.inline > 0 && first.bytes > 20000, `${path}: o CSS da página está no documento`, `${first.inline} <style>, ${first.bytes} caracteres`);
    t.ok(
      /Anton Fallback/.test(first.face ?? "") && first.text === "#f6f6f2" && first.body === "rgb(9, 10, 12)" && /Anton Fallback/.test(first.title ?? ""),
      `${path}: os tokens do N1 valem`,
      JSON.stringify(first),
    );
  }

  // A Versão CLI e o backoffice também: `inlineCss` vale para o app inteiro.
  for (const path of ["/en/terminal", "/admin/login"]) {
    await page.open(path);
    const first = await page.evaluate(FIRST_CSS);
    t.equal([first.links, first.blocking], [0, []], `${path}: nada segura a primeira pintura`);
    t.ok(first.inline > 0, `${path}: o CSS em <style>`, `${first.inline} <style>, ${first.bytes} caracteres`);
  }
  await page.open("/en/terminal");
  t.equal(await page.evaluate(`getComputedStyle(document.body).backgroundColor`), "rgb(40, 42, 54)", "/en/terminal: com o fundo da Versão CLI");

  // As pré-cargas das experiências, que a carreira pede todas: com o CSS em
  // cada segmento, o `[slug]` ficou no limite do que o Next dobra no filho, e
  // o roteador pedia arquivos que não existiam (`prefetchInlining`, next.config.ts).
  const PREFETCHES = `performance.getEntriesByType("resource")
    .filter((e) => e.name.includes("_rsc="))
    .map((e) => [new URL(e.name).pathname, e.responseStatus])`;
  for (const path of ["/en/career", "/pt-BR/career"]) {
    await site(page, path);
    // O roteador pede uma experiência quando o link dela entra na tela: a
    // carreira inteira passa por ela, e a contagem para por 1 s.
    for (let i = 0; i < 30; i++) {
      await page.evaluate("window.scrollBy(0, innerHeight * 0.6)");
      await sleep(150);
    }
    let prefetches = [];
    for (let still = 0, i = 0; still < 4 && i < 40; i++) {
      await sleep(250);
      const now = await page.evaluate(PREFETCHES);
      still = now.length > 0 && now.length === prefetches.length ? still + 1 : 0;
      prefetches = now;
    }
    const failed = prefetches.filter(([, status]) => status !== 200);
    const reached = prefetches.some(([url]) => url.startsWith(`${path}/`));
    t.ok(reached && failed.length === 0, `${path}: as pré-cargas das experiências respondem 200`, `${prefetches.length} pré-cargas; ${JSON.stringify(failed)}`);
  }

  // Como cada página se vê numa carga, e os arquivos de CSS que ela traz.
  await site(page, "/en/projects");
  const project = await page.evaluate(`document.querySelector('#content ul a[href^="/en/projects/"]').getAttribute("href")`);
  const want = {};
  const files = {};
  for (const path of ["/en/projects", project, "/en", "/en/summary", "/pt-BR/summary"]) {
    await site(page, path);
    want[path] = await look(page);
    files[path] = (await page.evaluate(CSS_FILES)).inline;
  }

  // Da home à lista, a um projeto, de volta à home e ao resumo, pelos links.
  // O roteador traz o CSS que falta à página nova: em `<style>`, que vêm na
  // carga útil do RSC (da pré-carga ou não), ou em folhas; o que a página já
  // tem não vem de novo. Cada arquivo que a carga da página traz está no
  // documento, e o retrato é o da carga.
  await site(page, "/en");
  await look(page);
  for (const [link, path] of [
    ['footer a[href="/en/projects"]', "/en/projects"],
    [`#content ul a[href="${project}"]`, project],
    ['header a[href="/en"][aria-label]', "/en"],
    ['footer a[href="/en/summary"]', "/en/summary"],
  ]) {
    const before = await page.evaluate(CSS_FILES);
    await page.evaluate(`document.querySelector(${JSON.stringify(link)}).click()`);
    await arrive(page, path);
    const got = await look(page);
    t.equal(differences(got, want[path]), "", `${path}, pelo roteador: como na carga`);
    const now = await page.evaluate(CSS_FILES);
    const have = new Set([...now.inline, ...now.linked]);
    const sheets = now.linked.filter((file) => !before.linked.includes(file)).length;
    const styles = now.inline.filter((file) => !before.inline.includes(file)).length;
    t.equal(
      [files[path].length > 0, files[path].filter((file) => !have.has(file)), now.unloaded, now.failed],
      [true, [], [], []],
      `${path}, pelo roteador: todo o CSS da página está no documento, carregado (${sheets} arquivos novos em folhas, ${styles} em <style>)`,
    );
  }

  // A troca de idioma, do resumo, é uma carga de documento: o CSS vem em linha de novo.
  await page.evaluate(`document.querySelector('header a[hreflang="pt-BR"]').click()`);
  await page.waitFor(`location.pathname === "/pt-BR/summary"`, "o resumo em português", 8000);
  await ready(page);
  const got = await look(page);
  t.equal(differences(got, want["/pt-BR/summary"]), "", "/pt-BR/summary, pela troca de idioma: como na carga");
  const first = await page.evaluate(FIRST_CSS);
  t.equal([first.links, first.blocking, first.inline > 0], [0, [], true], "/pt-BR/summary, pela troca de idioma: o CSS em <style>, sem folha");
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

/* ── a linha da passagem (D36) ──────────────────────────────────────────── */

/**
 * As linhas de uma seção: a forma (altura, posição, origem e transição do
 * enchimento), a cor da trilha e a do enchimento, e quanto cada uma está
 * cheia, pelo que se vê (a escala, 0 a 1).
 */
const PASS_LINES = (id) => `[...document.querySelectorAll("#${id} [data-pass-line]")].map((line) => {
  const own = getComputedStyle(line);
  const fill = getComputedStyle(line, "::after");
  return {
    look: [own.height, own.position, fill.transformOrigin, fill.transitionProperty, fill.transitionDuration, fill.transitionTimingFunction].join(" "),
    track: own.backgroundColor,
    color: fill.backgroundColor,
    full: fill.transform === "none" ? 1 : Math.round(new DOMMatrixReadOnly(fill.transform).a * 100) / 100,
  };
})`;

/** A cor que um token tem na superfície da seção (o papel da garagem, o escuro do voo). */
const TOKEN = (id, name) => `(() => {
  const probe = document.createElement("i");
  probe.style.color = "var(${name})";
  document.getElementById("${id}").append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
})()`;

/** A rolagem a `p` do trecho em que o quadro da seção fica preso. */
const INTO = (id, p) => `(() => {
  const s = document.getElementById("${id}");
  const f = s.querySelector("h2").parentElement;
  const top = parseFloat(getComputedStyle(f).top) || 0;
  const start = s.getBoundingClientRect().top + scrollY - top;
  window.scrollTo({ top: Math.round(start + ${p} * (s.offsetHeight - f.offsetHeight)), behavior: "instant" });
})()`;

/** Cheias as que passaram, uma em parte, vazias as seguintes. */
const passing = (fills) => {
  const k = fills.findIndex((full) => full < 1);
  return k > 0 && fills[k] > 0 && fills.slice(k + 1).every((full) => full === 0);
};

/**
 * A garagem e Como trabalho mostram a passagem com a mesma linha (D36): a
 * mesma forma, a trilha da linha da superfície e o laranja da superfície,
 * cheia nos passos que passaram, em parte no atual, vazia nos seguintes, sem
 * transição enquanto a rolagem conduz; depois da escolha do visitante, só a
 * linha escolhida cheia, com a mesma transição nas duas.
 */
async function passLine(page, t) {
  await site(page, "/en");
  await page.evaluate(INTO("projects", 0.5));
  await sleep(1100);
  const garage = await page.evaluate(PASS_LINES("projects"));
  await page.evaluate(INTO("method", 0.6));
  await sleep(400);
  const flight = await page.evaluate(PASS_LINES("method"));
  t.equal([garage.length, flight.length], [3, 4], "uma linha por app e uma por cena");
  const looks = new Set([...garage, ...flight].map((line) => line.look));
  t.equal(looks.size, 1, "a mesma forma nas duas seções enquanto a rolagem conduz", [...looks].join(" | "));
  t.ok([...looks][0].startsWith("2px absolute") && [...looks][0].includes(" 0s "), "2 px, do começo, sem transição", [...looks][0]);
  for (const [id, lines] of [["projects", garage], ["method", flight]]) {
    const [track, orange] = [await page.evaluate(TOKEN(id, "--line")), await page.evaluate(TOKEN(id, "--accent-2"))];
    t.ok(lines.every((line) => line.track === track && line.color === orange), `#${id}: a trilha é --line e o enchimento --accent-2 da superfície`, JSON.stringify({ track, orange, lines: lines.map((line) => [line.track, line.color]) }));
    t.ok(passing(lines.map((line) => line.full)), `#${id}: cheia no que passou, em parte no atual, vazia no seguinte`, JSON.stringify(lines.map((line) => line.full)));
  }

  await page.click(`#method [role=group][aria-label=${JSON.stringify(en.site.n1.method.scenesLabel)}] button:nth-child(2)`);
  await sleep(700);
  const flightRest = await page.evaluate(PASS_LINES("method"));
  await page.evaluate(INTO("projects", 0.5));
  await sleep(1100);
  await page.click("#projects ul > li:nth-child(3) button");
  await sleep(900);
  const garageRest = await page.evaluate(PASS_LINES("projects"));
  t.equal(flightRest.map((line) => line.full), [0, 1, 0, 0], "escolhida uma cena, só a linha dela cheia");
  t.equal(garageRest.map((line) => line.full), [0, 0, 1], "escolhido um app, só a linha dele cheia");
  const rested = new Set([...garageRest, ...flightRest].map((line) => line.look));
  t.equal(rested.size, 1, "e a mesma transição nas duas", [...rested].join(" | "));
  t.ok(!rested.has([...looks][0]), "uma transição curta, que a rolagem não tinha", [...rested][0]);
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
    { name: "n1:fontes atrasadas", run: lateFaces },
    { name: "n1:fontes atrasadas nas páginas", run: lateFacesPages },
    { name: "n1:css em linha", run: inlineCss },
    { name: "n1:rádio parado com movimento reduzido", run: radioStill },
    { name: "n1:rádio sem deslocar a página", run: radioWithoutShift },
    { name: "n1:impressão antes da rolagem", run: print },
    { name: "n1:passagem entre páginas", run: passage },
    { name: "n1:rolagem", run: scrolling },
    { name: "n1:linha da passagem", run: passLine },
    { name: "n1:kit no celular", run: kitOnPhone },
  ];
}
