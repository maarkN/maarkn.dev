/**
 * Casos do N1 em scripts/e2e-site.mjs (change n1-redesign): o orçamento de
 * JavaScript da home, o som baixado só no clique e a home parada sem quadro
 * do motor.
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

async function still(page, t) {
  await site(page, "/en", { before: COUNT_FRAMES });
  await sleep(1500);
  const start = await page.evaluate("window.__n1Frames");
  await sleep(5000);
  const asked = (await page.evaluate("window.__n1Frames")) - start;
  t.equal(asked, 0, "com a home parada por 5 s, nenhum quadro é pedido");
  await page.evaluate("window.scrollBy(0, 600)");
  await sleep(400);
  t.ok((await page.evaluate("window.__n1Frames")) > start, "e a rolagem pede quadros");
  t.equal(page.errors, [], "nenhum erro no console");
}

export function n1Cases() {
  return [
    { name: "n1:orçamento", run: budget },
    { name: "n1:som no clique", run: soundOnClick },
    { name: "n1:home parada", run: still },
  ];
}
