#!/usr/bin/env node
/**
 * Lighthouse no perfil de celular (Moto G Power, CPU 4×, 1,6 Mbps / 150 ms),
 * a mediana de três execuções, na home, na lista de projetos, num projeto e na
 * carreira; confere a home contra os limites de `site-seo-performance`.
 *
 *   pnpm build && pnpm exec next start -H 127.0.0.1 -p 5050
 *   node scripts/lighthouse.mjs                    # localhost: os dois modos
 *   E2E_BASE=https://maarkn.dev node scripts/lighthouse.mjs   # produção
 *   … --runs 5                                     # outra quantidade de execuções
 *   … --out <pasta>                                # guarda os relatórios JSON
 *   … --page /en --page /en/career                 # só estas páginas
 *   … --mode devtools                              # só um dos modos
 *   … --json
 *
 * Contra `localhost` ("Medição local da home") roda o modo simulado, o padrão,
 * e o com o throttling aplicado às requisições (`devtools`). O simulado (Lantern)
 * conta como pré-requisito da pintura todo script que chegou antes dela, e em
 * `localhost` todos chegam: o LCP sai inflado por construção, e com ele a nota.
 * Por isso a nota e o LCP da home têm limite no `devtools`; no simulado ficam
 * registrados, e o CLS e o elemento LCP valem nos dois. Contra qualquer outro
 * endereço ("Core Web Vitals da home") roda só o simulado, com todos os limites.
 * As outras páginas só se registram: a spec não lhes dá limite.
 *
 * Lighthouse pela versão fixa abaixo (`npx`), sem dependência nova. Ele mesmo
 * abre e fecha o Chrome na porta CDP_PORT; CHROME_PATH troca o navegador.
 *
 * Sai 0 com a home dentro dos limites, 1 fora deles e 2 quando nada pôde ser
 * medido (servidor fora do ar, Lighthouse que falhou).
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const LIGHTHOUSE = "lighthouse@12.8.2";
const BASE = (process.env.E2E_BASE ?? "http://localhost:5050").replace(/\/$/, "");
const PORT = Number(process.env.CDP_PORT ?? 9335);

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  const next = i === -1 ? undefined : argv[i + 1];
  return next && !next.startsWith("--") ? next : fallback;
};
const RUNS = Number(flag("runs", 3));
/** Every value of a repeatable flag (`--page /en --page /en/career`). */
const flags = (name) => argv.flatMap((arg, i) => (arg === `--${name}` && argv[i + 1] && !argv[i + 1].startsWith("--") ? [argv[i + 1]] : []));
const ONLY_PAGES = flags("page");
const ONLY_MODES = flags("mode");
const OUT = flag("out", null);
const AS_JSON = argv.includes("--json");

const LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(BASE).hostname);
const MODES = (LOCAL ? ["simulate", "devtools"] : ["simulate"]).filter((mode) => ONLY_MODES.length === 0 || ONLY_MODES.includes(mode));

/**
 * Os limites da home, por modo (openspec/specs/site-seo-performance/spec.md).
 * `score` em pontos, `lcp` em segundos; `text`: o elemento LCP vem do HTML do
 * servidor, o texto da abertura ou a imagem da cena dela (D28).
 */
const LIMITS = LOCAL
  ? {
      spec: "Medição local da home",
      simulate: { cls: 0.02, text: true },
      devtools: { score: 95, lcp: 2.0, cls: 0.02, text: true },
    }
  : {
      spec: "Core Web Vitals da home",
      simulate: { score: 95, lcp: 2.0, cls: 0.02, text: true },
    };

/* ── a medição ───────────────────────────────────────────────────────────── */

function lighthouse(url, mode, file) {
  const args = [
    "-y",
    LIGHTHOUSE,
    url,
    `--port=${PORT}`,
    "--chrome-flags=--headless=new",
    "--only-categories=performance",
    "--output=json",
    `--output-path=${file}`,
    "--quiet",
  ];
  if (mode === "devtools") args.push("--throttling-method=devtools");
  const run = spawnSync("npx", args, { stdio: ["ignore", "ignore", "pipe"], encoding: "utf8" });
  if (run.status !== 0) {
    throw new Error(`lighthouse saiu ${run.status}: ${(run.stderr ?? "").trim().split("\n").slice(-3).join(" ")}`);
  }
  const report = JSON.parse(readFileSync(file, "utf8"));
  if (report.runtimeError) throw new Error(`lighthouse: ${report.runtimeError.code} ${report.runtimeError.message}`);
  return report;
}

function metrics(report) {
  const audits = report.audits;
  const node = audits["largest-contentful-paint-element"]?.details?.items?.[0]?.items?.[0]?.node;
  return {
    score: Math.round(report.categories.performance.score * 100),
    lcp: audits["largest-contentful-paint"].numericValue / 1000,
    fcp: audits["first-contentful-paint"].numericValue / 1000,
    tbt: audits["total-blocking-time"].numericValue,
    cls: audits["cumulative-layout-shift"].numericValue,
    element: node ? { label: node.nodeLabel ?? "", snippet: node.snippet ?? "" } : null,
  };
}

/** O texto de um endereço; antes de qualquer execução, que deixa a conexão guardada velha. */
async function read(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} respondeu ${response.status}`);
  return response.text();
}

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** O texto que o servidor mandou, sem os scripts (o payload do RSC repete o texto). */
function serverText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

/**
 * O elemento LCP vem do HTML que o servidor mandou: um texto que já está nele,
 * ou uma imagem com o endereço que ele já traz (a arte da abertura, D28).
 */
function fromHtml(element, { text, html }) {
  if (!element) return false;
  if (/^<img\b/i.test(element.snippet)) {
    const src = element.snippet.match(/\ssrc="([^"]+)"/)?.[1];
    if (!src) return false;
    const { pathname, search } = new URL(src.replaceAll("&amp;", "&"), BASE);
    return html.includes(`${pathname}${search}`);
  }
  if (/^<(svg|canvas|video|image|picture)\b/i.test(element.snippet)) return false;
  // The label is the text as painted: a title in capitals (`text-transform`) is lower case in the HTML.
  const start = element.label.replace(/…$/, "").replace(/\s+/g, " ").trim().slice(0, 30).toLowerCase();
  return start.length > 0 && text.toLowerCase().includes(start);
}

/** A home, a lista, o primeiro projeto do sitemap e a carreira, em inglês. */
async function pages() {
  if (ONLY_PAGES.length > 0) return ONLY_PAGES;
  const xml = await read(`${BASE}/sitemap.xml`);
  const project = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map(([, loc]) => new URL(loc).pathname)
    .find((path) => /^\/en\/projects\/[^/]+$/.test(path));
  return ["/en", "/en/projects", project, "/en/career"].filter(Boolean);
}

/* ── os limites ──────────────────────────────────────────────────────────── */

function check(mode, row) {
  const limit = LIMITS[mode];
  if (!limit) return [];
  const checks = [];
  if (limit.score !== undefined) checks.push({ ok: row.score >= limit.score, what: `nota ${row.score} ≥ ${limit.score}` });
  if (limit.lcp !== undefined) checks.push({ ok: row.lcp <= limit.lcp, what: `LCP ${row.lcp.toFixed(2)} s ≤ ${limit.lcp.toFixed(1)} s` });
  if (limit.cls !== undefined) checks.push({ ok: row.cls <= limit.cls, what: `CLS ${row.cls.toFixed(3)} ≤ ${limit.cls}` });
  if (limit.text) checks.push({ ok: row.text, what: `elemento LCP vem do HTML do servidor (${row.element?.snippet.slice(0, 40) ?? "nenhum"})` });
  return checks.map((c) => ({ ...c, what: `${mode}: ${c.what}` }));
}

/* ── execução ────────────────────────────────────────────────────────────── */

async function main() {
  let paths;
  const texts = new Map();
  try {
    paths = await pages();
    for (const path of paths) {
      const html = await read(`${BASE}${path}`);
      texts.set(path, { text: serverText(html), html });
    }
  } catch (error) {
    console.error(`nada medido: ${BASE} não responde (${error.cause?.code ?? error.message})`);
    process.exit(2);
  }
  const dir = OUT ?? mkdtempSync(join(tmpdir(), "lighthouse-"));
  mkdirSync(dir, { recursive: true });

  const rows = [];
  let broken = null;
  try {
    for (const path of paths) {
      const text = texts.get(path);
      for (const mode of MODES) {
        const runs = [];
        for (let i = 1; i <= RUNS; i++) {
          const file = join(dir, `${mode}${path.replaceAll("/", "_")}-${i}.json`);
          runs.push(metrics(lighthouse(`${BASE}${path}`, mode, file)));
        }
        const pick = (key) => median(runs.map((run) => run[key]));
        const element = runs[0].element;
        rows.push({
          path,
          mode,
          score: pick("score"),
          lcp: pick("lcp"),
          fcp: pick("fcp"),
          tbt: pick("tbt"),
          cls: pick("cls"),
          scores: runs.map((run) => run.score),
          element,
          text: runs.every((run) => fromHtml(run.element, text)),
        });
      }
    }
  } catch (error) {
    broken = error;
  } finally {
    if (!OUT) rmSync(dir, { recursive: true, force: true });
  }
  if (broken) {
    console.error(`nada medido: ${broken.message}${broken.cause ? ` (${broken.cause.code ?? broken.cause.message})` : ""}`);
    process.exit(2);
  }

  const checks = rows.filter((row) => row.path === "/en").flatMap((row) => check(row.mode, row));
  const failed = checks.filter((c) => !c.ok);

  if (AS_JSON) {
    console.log(JSON.stringify({ base: BASE, lighthouse: LIGHTHOUSE, runs: RUNS, spec: LIMITS.spec, rows, checks }, null, 2));
  } else {
    console.log(`${LIGHTHOUSE} · celular · mediana de ${RUNS} · ${BASE}\n`);
    for (const row of rows) {
      console.log(
        `${row.path.padEnd(34)} ${row.mode.padEnd(9)} nota ${String(row.score).padStart(3)} (${row.scores.join("/")})` +
          `  LCP ${row.lcp.toFixed(2)} s  FCP ${row.fcp.toFixed(2)} s  TBT ${Math.round(row.tbt)} ms  CLS ${row.cls.toFixed(3)}` +
          `  LCP: ${row.text ? "do HTML" : "NÃO vem do HTML"} ${row.element?.snippet.slice(0, 48) ?? ""}`,
      );
    }
    console.log(`\nhome, "${LIMITS.spec}" (site-seo-performance):`);
    for (const c of checks) console.log(`  ${c.ok ? "✓" : "✗"} ${c.what}`);
    if (OUT) console.log(`\nrelatórios em ${dir}`);
  }
  process.exit(failed.length > 0 ? 1 : 0);
}

await main();
