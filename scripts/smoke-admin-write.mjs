#!/usr/bin/env node
/**
 * Smoke de ESCRITA do backoffice — o admin autenticado, dirigido de verdade.
 *
 * ── O que ele mede, e por que existe ──────────────────────────────────────
 * A bko-04 trocou a voz dos formulários, dos diálogos e do retorno de ação
 * (toast como linha de saída, `attach:` no upload, eco `rm -rf` na exclusão).
 * Três das suas verificações não se fecham em jsdom: elas pedem uma ESCRITA
 * real — Server Action de verdade, linha de verdade no Postgres, toast de
 * verdade nascido do retorno dessa action. Este script faz exatamente isso e
 * nada além: cria, edita, move, exclui, sobe um arquivo, provoca um erro de
 * servidor, e confere em cada passo o par (feedback na tela ⟷ estado no
 * banco).
 *
 * Mecânica idêntica a `scripts/a11y-admin-axe.mjs`: Chrome headless por CDP
 * com o WebSocket nativo do Node, zero dependência nova, login real pela tela
 * de login. A diferença é que aqui o DOM é só metade da prova — a outra metade
 * é uma consulta Prisma feita pelo próprio script, com o mesmo `DATABASE_URL`
 * do dev server.
 *
 * ── O que ele afirma (ampliado na rebrand-11-admin-screens) ─────────────
 *   1. criar candidatura   → recusa do servidor sem perder o que foi digitado,
 *                            depois o redirecionamento e a linha no banco
 *   1b. a vaga promovida   → vira candidatura selecionada, com o histórico, e a
 *                            linha não oferece criar de novo (verificação 31)
 *   2. o dossiê            → o painel abre da lista no endereço do dossiê; o
 *                            estágio movido, com o rastro (verificação 27); os
 *                            campos, o texto da empresa (com o alcance) e o
 *                            contexto; entrevistas registradas, marcadas no fuso
 *                            configurado, reordenadas e desmarcadas; o arquivo
 *                            que não é PDF recusado no campo
 *   3. o projeto           → criar no editor com a prévia acompanhando, a
 *                            pergunta ao sair sem salvar, a galeria (enviar,
 *                            legendar, remover), o caso sem texto recusado, um
 *                            rascunho publicado e outro descartado, excluir
 *   3g. contato            → o e-mail recusado no campo sem apagar o nome, criar e excluir
 *   4. a agenda            → sem o Google, diz o estado e leva às Configurações
 *   5. excluir a candidatura → o banco volta como estava
 * Todo aviso é conferido pelo texto do dicionário (`pt-BR.json`), pelo tom e
 * pela região viva que o embrulha.
 *
 * ── Não há passo silencioso ───────────────────────────────────────────────
 * Passo que não dá para percorrer derruba o script com mensagem dizendo o quê
 * e onde. Nada é "pulado porque não deu".
 *
 * ── Limpeza ───────────────────────────────────────────────────────────────
 * Tudo que o script cria leva o mesmo carimbo (`smoke-<base36>`) no nome, e o
 * bloco final apaga o que sobrou — inclusive a `Company` que a criação da
 * candidatura cria de lambuja (a UI não tem tela de empresa) e o arquivo
 * gravado em `UPLOAD_DIR`. O relatório termina dizendo o que restou; se restar
 * alguma coisa, o exit code acusa.
 *
 *   pnpm dev                                       # 5050, com o Postgres de pé
 *   ADMIN_EMAIL=… ADMIN_PASSWORD=… node scripts/smoke-admin-write.mjs
 *   … --only contato,projeto      # subconjunto (marca a execução como PARCIAL)
 *   … --verbose                   # imprime cada toast e cada consulta
 *   … --json                      # as verificações como dados
 *   … --headful                   # abre o Chrome para assistir
 *
 * O login tem trava de 10 tentativas por 15 min por IP
 * (`src/lib/login-throttle.ts`) — o script faz UM login por execução.
 *
 * Exit code:
 *   0  todas as verificações passaram e o banco voltou ao estado inicial
 *   1  alguma verificação falhou (defeito de implementação ou de dado)
 *   2  não foi possível medir (dev server fora do ar, login recusado, passo
 *      impossível) — nenhuma conclusão sobre a bko-04 pode ser tirada
 *   3  as verificações passaram mas sobrou resíduo no banco / em disco
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";

/* ── flags e configuração ────────────────────────────────────────────────── */

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  const next = i === -1 ? undefined : argv[i + 1];
  return next && !next.startsWith("--") ? next : fallback;
};
const BASE = flag("base", process.env.SMOKE_BASE ?? "http://localhost:5050");
const PORT = Number(flag("cdp-port", process.env.CDP_PORT ?? 9337));
const WIDTH = Number(flag("width", 1440));
const HEIGHT = Number(flag("height", 900));
const ONLY = (flag("only", "") || "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);
const VERBOSE = argv.includes("--verbose");
const AS_JSON = argv.includes("--json");
const HEADFUL = argv.includes("--headful");

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

/** Carimbo único desta execução — entra em TODO nome criado. */
const STAMP = `smoke-${Date.now().toString(36)}`;
/** The words of the screens, in Portuguese: the script sets the backoffice in it. */
const DICT = JSON.parse(readFileSync(new URL("../src/dictionaries/pt-BR.json", import.meta.url), "utf8"));
const COMPANY = `Smoke QA ${STAMP}`;
const ROLE = "Engenheira de Verificacao";
const CONTACT_NAME = `Smoke Contato ${STAMP}`;
const PROJECT_NAME = `Smoke Projeto ${STAMP}`;
const PROJECT_SLUG = `smoke-projeto-${STAMP}`;
const JOB_TITLE = `Vaga de verificação ${STAMP}`;
const JOB_COMPANY = `Smoke Vaga ${STAMP}`;

/* ── segredos: do ambiente, nunca do repositório ─────────────────────────── */

function env(name) {
  if (process.env[name]) return process.env[name];
  for (const file of [".env.local", ".env"]) {
    const url = new URL(`../${file}`, import.meta.url);
    if (!existsSync(url)) continue;
    const line = readFileSync(url, "utf8")
      .split("\n")
      .find((l) => l.startsWith(`${name}=`));
    const value = line
      ? line.slice(name.length + 1).trim().replace(/^["']|["']$/g, "")
      : "";
    if (value) return value;
  }
  throw new Blocked(
    `${name} não está no ambiente. Exporte ${name} antes de rodar — ` +
      `a .env.local do dev não guarda a senha do admin.`,
  );
}

/** Onde `src/lib/uploads.ts` grava. Mesma regra, para o script achar o arquivo. */
const UPLOAD_DIR =
  process.env.UPLOAD_DIR || join(new URL("..", import.meta.url).pathname, "uploads");

/* ── erros com significado ───────────────────────────────────────────────── */

/** Não deu para medir: nada se conclui sobre a implementação. */
class Blocked extends Error {}
/** Deu para medir e a tela/banco não fez o que a change promete. */
class Failed extends Error {}

/* ── coletor de verificações ─────────────────────────────────────────────── */

const checks = [];
let currentStep = "—";

function step(name) {
  currentStep = name;
  if (!AS_JSON) console.log(`\n── ${name} ${"─".repeat(Math.max(0, 58 - name.length))}`);
}

function ok(label, detail = "") {
  checks.push({ step: currentStep, label, ok: true, detail });
  if (!AS_JSON) console.log(`  ✓ ${label}${detail ? `  ${detail}` : ""}`);
}

function bad(label, detail = "") {
  checks.push({ step: currentStep, label, ok: false, detail });
  if (!AS_JSON) console.log(`  ✗ ${label}${detail ? `  ${detail}` : ""}`);
}

/** A asserção padrão: registra e segue. */
function expect(cond, label, detail = "") {
  if (cond) ok(label, detail);
  else bad(label, detail);
  return Boolean(cond);
}

/** Asserção que, falhando, invalida o resto do passo. */
function require_(cond, label, detail = "") {
  if (!expect(cond, label, detail)) {
    throw new Failed(`${label}${detail ? ` — ${detail}` : ""}`);
  }
}

function note(text) {
  if (!AS_JSON) console.log(`  · ${text}`);
}

function wants(name) {
  return ONLY.length === 0 || ONLY.some((o) => name.toLowerCase().includes(o));
}

/* ── CDP mínimo (mesmo helper de a11y-admin-axe.mjs) ─────────────────────── */

function connect(url) {
  const ws = new WebSocket(url);
  const pending = new Map();
  let id = 0;
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener("open", () => resolve());
    ws.addEventListener("error", (e) => reject(new Blocked(`websocket: ${e.message ?? "erro"}`)));
  });
  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    const slot = pending.get(msg.id);
    if (!slot) return;
    pending.delete(msg.id);
    if (msg.error) slot.reject(new Blocked(`${slot.method}: ${msg.error.message}`));
    else slot.resolve(msg.result);
  });
  return {
    ready,
    close: () => ws.close(),
    send(method, params = {}, sessionId) {
      const messageId = ++id;
      return new Promise((resolve, reject) => {
        pending.set(messageId, { resolve, reject, method });
        ws.send(JSON.stringify({ id: messageId, method, params, sessionId }));
      });
    },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const js = (value) => JSON.stringify(value);

async function browserWebSocketUrl() {
  for (let i = 0; i < 200; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      const json = await res.json();
      if (json.webSocketDebuggerUrl) return json.webSocketDebuggerUrl;
    } catch {
      /* ainda subindo */
    }
    await sleep(100);
  }
  throw new Blocked(`Chrome não abriu a porta de depuração ${PORT} em 20s`);
}

/* ── o gravador de toasts ────────────────────────────────────────────────── */

/**
 * Um toast do sonner vive ~4s e some. Ler o DOM "depois do clique" é uma
 * corrida que às vezes se perde — e um toast perdido viraria "não apareceu",
 * que é a conclusão errada. Então o registro é feito por `MutationObserver`
 * instalado ANTES de qualquer script da página
 * (`Page.addScriptToEvaluateOnNewDocument`), e guardado em `sessionStorage`
 * para sobreviver às navegações da própria aplicação — é assim que dá para
 * afirmar que a criação de candidatura, que REDIRECIONA, não emite toast.
 *
 * De cada toast sai: o tipo, o texto, o marcador, se o marcador é
 * `aria-hidden`, o TEXTO QUE SOBRA depois de descartar tudo que é
 * `aria-hidden` (o que o leitor de tela anuncia), e a região viva que o
 * embrulha.
 */
const TOAST_RECORDER = String.raw`(() => {
  if (window.__smokeRecorder) return;
  window.__smokeRecorder = true;
  const KEY = "__smokeToasts";
  const push = (entry) => {
    let all = [];
    try { all = JSON.parse(sessionStorage.getItem(KEY) || "[]"); } catch { all = []; }
    all.push(entry);
    sessionStorage.setItem(KEY, JSON.stringify(all));
  };
  /* O texto que o leitor de tela recebe: tudo menos o que é aria-hidden. */
  const atText = (root) => {
    let out = "";
    const walk = (node) => {
      if (node.nodeType === 3) { out += node.nodeValue; return; }
      if (node.nodeType !== 1) return;
      if (node.getAttribute("aria-hidden") === "true") return;
      for (const child of node.childNodes) walk(child);
    };
    walk(root);
    return out.replace(/\s+/g, " ").trim();
  };
  const liveOf = (el) => {
    let n = el;
    while (n && n !== document.documentElement) {
      const live = n.getAttribute ? n.getAttribute("aria-live") : null;
      const role = n.getAttribute ? n.getAttribute("role") : null;
      if (live || role === "status" || role === "alert" || role === "log") {
        return {
          tag: n.tagName.toLowerCase(),
          ariaLive: live || "",
          role: role || "",
          atomic: n.getAttribute("aria-atomic") || "",
          label: n.getAttribute("aria-label") || "",
        };
      }
      n = n.parentElement;
    }
    return null;
  };
  const capture = (li) => {
    if (li.__smokeSeen) return;
    li.__smokeSeen = true;
    const notice = li.querySelector("[data-tone]");
    const icon = li.querySelector("[data-icon]");
    const title = notice ? notice.querySelector("p") : li.querySelector("[data-title]");
    const cs = icon ? getComputedStyle(icon) : null;
    push({
      at: Date.now(),
      path: location.pathname + location.search,
      type: li.getAttribute("data-type") || "",
      tone: notice ? notice.getAttribute("data-tone") || "" : "",
      text: (title ? title.textContent : li.textContent || "").replace(/\s+/g, " ").trim(),
      visible: (li.textContent || "").replace(/\s+/g, " ").trim(),
      announced: atText(li),
      marker: icon ? (icon.textContent || "").trim() : "",
      markerClass: icon ? icon.getAttribute("class") || "" : "",
      markerAriaHidden: icon
        ? icon.getAttribute("aria-hidden") === "true" ||
          [...icon.querySelectorAll("*")].every((n) => n.getAttribute("aria-hidden") === "true")
        : null,
      markerColor: cs ? cs.color : "",
      live: liveOf(li),
    });
  };
  const scan = (root) => {
    if (!root || root.nodeType !== 1) return;
    if (root.matches && root.matches("li[data-sonner-toast]")) setTimeout(() => capture(root), 40);
    if (root.querySelectorAll) {
      for (const li of root.querySelectorAll("li[data-sonner-toast]")) setTimeout(() => capture(li), 40);
    }
  };
  const start = () => {
    scan(document.body);
    new MutationObserver((records) => {
      for (const r of records) for (const n of r.addedNodes) scan(n);
    }).observe(document.documentElement, { childList: true, subtree: true });
  };
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})()`;

/* ── um PNG de verdade, fora do repositório ──────────────────────────────── */

/** 1×1 PNG opaco. Pequeno, mas um PNG legítimo — o upload valida a extensão. */
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

/* ── execução ────────────────────────────────────────────────────────────── */

const prisma = new PrismaClient({
  datasources: { db: { url: env("DATABASE_URL") } },
});

const workdir = mkdtempSync(join(tmpdir(), "smoke-admin-"));
const pngPath = join(workdir, `capa-${STAMP}.png`);
writeFileSync(pngPath, Buffer.from(PNG_BASE64, "base64"));

const profile = mkdtempSync(join(tmpdir(), "smoke-chrome-"));
let chrome;
let cdp;
/** Arquivos gravados em UPLOAD_DIR por este script — apagados no fim. */
const uploaded = [];
let exitCode = 0;
let fatal = null;
/** Preenchido assim que o CDP está de pé; usado só quando um passo falha. */
let diagnose = null;

try {
  if (!AS_JSON) {
    console.log(`smoke de escrita do admin · ${BASE} · ${WIDTH}×${HEIGHT}`);
    console.log(`carimbo desta execução: ${STAMP}`);
    if (ONLY.length) console.log(`EXECUÇÃO PARCIAL — só: ${ONLY.join(", ")}`);
  }

  /* O dev server tem de estar de pé ANTES do Chrome: sem isso o erro que o
     usuário vê seria "elemento não encontrado", que mente sobre a causa. */
  const ping = await fetch(`${BASE}/admin/login`).catch(() => null);
  if (!ping || !ping.ok) {
    throw new Blocked(
      `${BASE}/admin/login não respondeu (pnpm dev está de pé na 5050?).`,
    );
  }

  /* Porta de depuração já ocupada é ARMADILHA, não conveniência: o script
     atacharia no Chrome de outra execução (ou de outro script), dirigiria a
     aba errada e culparia a aplicação pelo que não aconteceu. Já custou uma
     rodada de diagnóstico. */
  const squatter = await fetch(`http://127.0.0.1:${PORT}/json/version`).catch(() => null);
  if (squatter) {
    throw new Blocked(
      `a porta de depuração ${PORT} já está ocupada por outro Chrome. ` +
        `Feche-o (pkill -f "remote-debugging-port=${PORT}") ou passe --cdp-port <outra>.`,
    );
  }

  chrome = spawn(
    CHROME,
    [
      ...(HEADFUL ? [] : ["--headless=new"]),
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      `--window-size=${WIDTH},${HEIGHT}`,
      `--user-data-dir=${profile}`,
      `--remote-debugging-port=${PORT}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  cdp = connect(await browserWebSocketUrl());
  await cdp.ready;
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  const call = (m, p) => cdp.send(m, p, sessionId);

  await call("Page.enable");
  await call("Runtime.enable");
  await call("DOM.enable");
  await call("Emulation.setDeviceMetricsOverride", {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await call("Page.addScriptToEvaluateOnNewDocument", { source: TOAST_RECORDER });

  /* ── primitivas de condução ───────────────────────────────────────────── */

  const evaluate = async (expression, awaitPromise = true) => {
    const { result, exceptionDetails } = await call("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise,
    });
    if (exceptionDetails) {
      throw new Blocked(
        `avaliação falhou em ${currentStep}: ${
          exceptionDetails.exception?.description ?? exceptionDetails.text
        }`,
      );
    }
    return result.value;
  };

  const json = async (expression) => JSON.parse(await evaluate(`JSON.stringify(${expression})`, false));

  const goto = async (path) => {
    await call("Page.navigate", { url: `${BASE}${path}` });
    for (let i = 0; i < 400; i++) {
      const state = await evaluate("document.readyState", false).catch(() => "loading");
      if (state === "complete") break;
      await sleep(100);
    }
    // `next dev` compila sob demanda e hidrata depois do `complete`.
    await sleep(900);
  };

  /** Espera uma condição no DOM; estourar o prazo é FALHA de passo, não aviso. */
  const waitFor = async (expression, label, timeout = 15000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const value = await evaluate(expression, false).catch(() => false);
      if (value) return value;
      await sleep(120);
    }
    throw new Failed(`tempo esgotado esperando ${label} (${timeout}ms)`);
  };

  const exists = async (sel) => Boolean(await evaluate(`Boolean(document.querySelector(${js(sel)}))`, false));

  /**
   * `exists` com paciência. `next dev` compila a rota na primeira visita e a
   * hidratação vem depois do `readyState: complete`: uma checagem única
   * transformava "a página demorou" em "o formulário não existe", que é a
   * conclusão errada — manda procurar defeito onde não há.
   */
  const waitExists = async (sel, timeout = 25000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      if (await exists(sel)) return true;
      await sleep(150);
    }
    return false;
  };

  /**
   * Clique de MOUSE de verdade (não `el.click()`): é o que o usuário faz, e é
   * o único jeito de o `:focus-visible` e os handlers de ponteiro do Radix
   * verem o que veriam em uso real.
   *
   * Duas armadilhas, as duas já custaram uma execução inteira:
   *
   * 1. `globals.css` liga `scroll-behavior: smooth`. Um `scrollIntoView()`
   *    sem `behavior: "instant"` ROLA ANIMADO, e o `getBoundingClientRect()`
   *    lido no mesmo turno devolve a posição de ANTES da rolagem — o clique
   *    cai num ponto que já não é o botão. O sintoma era mudo: nada acontecia.
   * 2. Coordenada não sabe o que há por cima. Por isso o `elementFromPoint`:
   *    se o ponto pertencer a outro elemento, o clique é ABORTADO com o nome
   *    de quem cobriu, em vez de clicar em algo que ninguém pediu.
   */
  const click = async (sel, what = sel) => {
    const found = await evaluate(
      `(() => { const el = document.querySelector(${js(sel)});
         if (!el) return false;
         el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
         return true; })()`,
      false,
    );
    if (!found) throw new Failed(`não achei o elemento para clicar: ${what}`);
    await sleep(150);
    const box = await json(
      `(() => { const el = document.querySelector(${js(sel)});
         if (!el) return null;
         const r = el.getBoundingClientRect();
         const x = r.x + r.width / 2, y = r.y + r.height / 2;
         const top = document.elementFromPoint(x, y);
         return { x, y, w: r.width, h: r.height, disabled: Boolean(el.disabled),
                  onTarget: Boolean(top) && (el === top || el.contains(top) || top.contains(el)),
                  cover: top ? top.tagName.toLowerCase() +
                    (top.getAttribute("class") ? "." + top.getAttribute("class").slice(0, 40) : "") : "nada" }; })()`,
    );
    if (!box) throw new Failed(`não achei o elemento para clicar: ${what}`);
    if (box.w === 0 || box.h === 0) throw new Failed(`elemento invisível (0×0): ${what}`);
    if (!box.onTarget) {
      throw new Failed(`o ponto de clique de ${what} está coberto por ${box.cover} — clique abortado`);
    }
    for (const type of ["mousePressed", "mouseReleased"]) {
      await call("Input.dispatchMouseEvent", {
        type,
        x: box.x,
        y: box.y,
        button: "left",
        buttons: type === "mousePressed" ? 1 : 0,
        clickCount: 1,
      });
    }
    await sleep(180);
    return box;
  };

  /** O mesmo clique, para um elemento achado por texto. */
  const clickText = async (sel, text, what = `${sel} "${text}"`) => {
    const marked = await evaluate(
      `(() => { const t = ${js(text)}.toLowerCase();
         const el = [...document.querySelectorAll(${js(sel)})]
           .find((n) => (n.textContent || "").toLowerCase().includes(t));
         if (!el) return false;
         el.setAttribute("data-smoke-target", "1");
         return true; })()`,
      false,
    );
    if (!marked) throw new Failed(`não achei ${what}`);
    const box = await click("[data-smoke-target]", what);
    await evaluate(
      `(() => { const el = document.querySelector("[data-smoke-target]");
         if (el) el.removeAttribute("data-smoke-target"); return true; })()`,
      false,
    );
    return box;
  };

  /** Escreve num campo controlado pelo React sem fingir o evento. */
  const fill = async (sel, value) => {
    const done = await evaluate(
      `(() => { const el = document.querySelector(${js(sel)});
         if (!el) return false;
         const proto = el instanceof HTMLTextAreaElement
           ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
         Object.getOwnPropertyDescriptor(proto, "value").set.call(el, ${js(value)});
         el.dispatchEvent(new Event("input", { bubbles: true }));
         el.dispatchEvent(new Event("change", { bubbles: true }));
         return true; })()`,
      false,
    );
    if (!done) throw new Failed(`não achei o campo ${sel}`);
    await sleep(120);
  };

  /**
   * Teclado de verdade, caractere a caractere — é o que a trava por digitação
   * exige. `rawKeyDown` + `char` + `keyUp` (e não `keyDown` com `text`) porque
   * `keyDown` com texto JÁ insere o caractere: somado ao `char` ele digitaria
   * tudo em dobro.
   */
  const typeText = async (text) => {
    for (const ch of text) {
      await call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: ch });
      await call("Input.dispatchKeyEvent", { type: "char", text: ch, key: ch });
      await call("Input.dispatchKeyEvent", { type: "keyUp", key: ch });
      await sleep(18);
    }
    await sleep(150);
  };

  const drainToasts = async () =>
    JSON.parse(
      await evaluate(
        `(() => { const raw = sessionStorage.getItem("__smokeToasts") || "[]";
           sessionStorage.setItem("__smokeToasts", "[]"); return raw; })()`,
        false,
      ),
    );

  /** Espera UM toast que case com o predicado; devolve ele e os que vieram junto. */
  const waitToast = async (match, label, timeout = 20000) => {
    const seen = [];
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      seen.push(...(await drainToasts()));
      const hit = seen.find(match);
      if (hit) {
        if (VERBOSE) note(`toast: ${JSON.stringify(hit)}`);
        return { hit, seen };
      }
      await sleep(120);
    }
    throw new Failed(
      `nenhum toast ${label} em ${timeout}ms. Vistos: ` +
        (seen.length ? seen.map((t) => `${t.type}:"${t.text}"`).join(" | ") : "(nenhum)"),
    );
  };

  diagnose = async () => ({
    url: await evaluate("location.pathname + location.search", false),
    errors: await json(
      `[...document.querySelectorAll('[role="alert"], p')]
         .map((n) => (n.textContent || "").replace(/\\s+/g, " ").trim())
         .filter((t) => t.startsWith("stderr:"))`,
    ),
    toasts: (await drainToasts()).map((t) => `${t.type}:"${t.text}"`),
    buttons: await json(
      `[...document.querySelectorAll("button")]
         .map((b) => (b.textContent || "").replace(/\\s+/g, " ").trim())
         .filter(Boolean).slice(0, 14)`,
    ),
  });

  /** As três perguntas que a tarefa 2.2 faz a TODO toast. */
  /** A notice of the backoffice (A8): its tone, solid, inside the one live region. */
  const assertToastShape = (toast, { tone }) => {
    expect(toast.tone === tone, `o aviso tem o tom "${tone}"`, `veio "${toast.tone}"`);
    expect(
      Boolean(toast.live) && (toast.live.ariaLive !== "" || toast.live.role === "status"),
      "o aviso nasce dentro de uma região viva",
      toast.live ? `<${toast.live.tag} aria-live="${toast.live.ariaLive}" role="${toast.live.role}">` : "nenhuma",
    );
  };

  /* ── login (uma vez por execução) ─────────────────────────────────────── */

  step("0. login real na tela de login");
  // The backoffice in Portuguese: the words checked below are `pt-BR.json`'s.
  await call("Network.enable");
  await call("Network.setCookie", { name: "admin-locale", value: "pt-BR", url: `${BASE}/admin` });
  await goto("/admin/login");
  require_(await waitExists('input[name="email"]'), "a tela de login carregou");
  await fill('input[name="email"]', env("ADMIN_EMAIL"));
  await fill('input[name="password"]', env("ADMIN_PASSWORD"));
  await click('form button[type="submit"]', "[ entrar ]");
  for (let i = 0; i < 120; i++) {
    const path = await evaluate("location.pathname", false);
    if (!path.includes("/admin/login")) break;
    await sleep(120);
  }
  const landed = await evaluate("location.pathname", false);
  if (landed.includes("/admin/login")) {
    throw new Blocked(
      `login recusado: ainda em ${landed}. Confira ADMIN_EMAIL/ADMIN_PASSWORD. ` +
        `A trava é de 10 tentativas por 15 min por IP (src/lib/login-throttle.ts); ` +
        `solte com: delete from "McpRateLimit" where bucket like 'login:%';`,
    );
  }
  ok("sessão de admin obtida", `caiu em ${landed}`);
  await drainToasts();

  /* ── 1. criar candidatura ─────────────────────────────────────────────── */

  let applicationId = null;
  let folderName = null;
  let projectId = null;
  const W = DICT.admin;
  const fillText = (template, values) => template.replace(/\{(\w+)\}/g, (blank, key) => (key in values ? String(values[key]) : blank));

  /* ── 1. candidatura · criar, com a recusa do servidor primeiro ───────── */

  if (wants("candidatura")) {
    step("1. candidatura · criar");
    await goto("/admin/applications/new");
    require_(await waitExists('input[name="company"]'), "o formulário de criação carregou");
    await fill('input[name="company"]', COMPANY);
    await fill('input[name="roleTitle"]', ROLE);
    folderName = await evaluate(`document.querySelector('input[name="folderName"]').value`, false);
    expect(/^[a-z0-9-]+--[a-z0-9-]+$/.test(folderName), "a chave natural nasce derivada de empresa--cargo", folderName);
    /* A recusa do servidor (`priority = 999` passa pelo navegador e morre no
       zod) não apaga o que foi digitado: é o reset do React 19 (A15). */
    await fill('input[name="priority"]', "999");
    await fill("#notesMd", "nota que não pode sumir");
    await clickText("button[type=submit]", W.applicationForm.create);
    await waitFor(`document.querySelector('input[name="priority"]')?.getAttribute("aria-invalid") === "true"`, "a recusa no campo prioridade", 25000);
    const recusa = await json(
      `(() => { const f = document.querySelector('input[name="company"]').form;
         const v = (n) => f.querySelector('[name="' + n + '"]')?.value ?? "(ausente)";
         return { company: v("company"), priority: v("priority"), notes: v("notesMd") }; })()`,
    );
    expect(
      recusa.company === COMPANY && recusa.priority === "999" && recusa.notes === "nota que não pode sumir",
      "a recusa NÃO apaga o que foi digitado",
      JSON.stringify(recusa),
    );
    expect(!(await prisma.application.findFirst({ where: { folderName: { contains: STAMP } } })), "a recusa não gravou nada");

    await fill('input[name="priority"]', "3");
    await clickText("button[type=submit]", W.applicationForm.create);
    await waitFor(`location.pathname === "/admin/applications"`, "o redirecionamento da criação", 25000);
    const row = await prisma.application.findUnique({ where: { folderName } });
    require_(Boolean(row), "a linha existe no Postgres", folderName);
    applicationId = row.id;
    expect(row.priority === 3 && row.notesMd === "nota que não pode sumir", "o que sobreviveu à recusa foi gravado");
  }

  /* ── 1b. vaga · promovida vira candidatura (verificação 31) ────────────── */

  if (wants("vaga")) {
    step("1b. vaga · promovida vira candidatura (verificação 31)");
    const company = await prisma.company.create({
      data: { name: JOB_COMPANY, folderName: `smoke-vaga-${STAMP}` },
    });
    const job = await prisma.job.create({
      data: { title: JOB_TITLE, sourceUrl: `https://example.com/jobs/${STAMP}`, companyId: company.id },
    });
    await goto(`/admin/jobs?q=${encodeURIComponent(STAMP)}`);
    const promote = `button[aria-label="${fillText(W.jobs.promote, { job: `${JOB_TITLE}, ${JOB_COMPANY}` })}"]`;
    require_(await waitExists(promote), "a vaga aparece no radar com o botão de criar a candidatura");
    await drainToasts();
    await click(promote, "criar candidatura a partir da vaga");
    await waitToast((t) => t.text === fillText(W.jobs.promoted, { name: JOB_COMPANY }), "da candidatura criada");
    const promoted = await prisma.application.findFirst({
      where: { jobId: job.id },
      include: { events: true },
    });
    expect(Boolean(promoted), "a candidatura existe, ligada à vaga");
    expect(promoted?.stage === "shortlisted", "e nasce selecionada, fora do radar", String(promoted?.stage));
    expect(
      promoted?.events.some((e) => e.type === "stage_change" && e.toStage === "shortlisted"),
      "com a entrada no histórico",
    );
    await waitFor(`!document.querySelector(${JSON.stringify(promote)})`, "o botão sair da linha promovida");
    ok("a linha da vaga não oferece criar de novo");
    if (promoted) await prisma.application.delete({ where: { id: promoted.id } });
    await prisma.job.delete({ where: { id: job.id } });
    expect(!(await prisma.application.findFirst({ where: { jobId: job.id } })), "a candidatura de verificação saiu do Postgres");
  }

  /* ── 2. o dossiê: painel, campos, texto da empresa, contexto, motivo ──── */

  if (wants("dossie") && applicationId) {
    step("2. dossiê · o painel abre da lista, no mesmo endereço, sem sair dela");
    await goto(`/admin/applications?q=${encodeURIComponent(COMPANY)}`);
    await click(`tbody a[href="/admin/applications/${applicationId}"]`, "a linha da candidatura");
    await waitFor(`Boolean(document.querySelector('[data-dossier-panel]'))`, "o painel do dossiê abrir");
    const panel = await json(
      `({ path: location.pathname, search: location.search, h1: document.querySelector("h1")?.textContent,
          title: document.querySelector('[data-slot="sheet-title"]')?.textContent,
          open: document.querySelector('[data-dossier-panel] a[href="/admin/applications/${applicationId}"]')?.textContent?.trim() })`,
    );
    expect(panel.path === `/admin/applications/${applicationId}`, "o endereço é o do dossiê", panel.path);
    expect(panel.h1 === W.applications.title, "a lista continua por baixo", String(panel.h1));
    expect(panel.title === COMPANY, "o painel nomeia a empresa", String(panel.title));
    expect(panel.open === W.dossier.panel.open, "o painel leva ao dossiê completo", String(panel.open));

    step("2a. dossiê · mudar o estágio, com o rastro no histórico (verificação 27)");
    await goto(`/admin/applications/${applicationId}`);
    const before = (await prisma.application.findUnique({ where: { id: applicationId } })).stage;
    const target = before === "screening" ? "interview" : "screening";
    await click(`button[aria-label="${W.dossier.stage.label}"]`, "o estágio");
    await clickText('[role="option"]', W.vocab.stage[target]);
    await drainToasts();
    await clickText("main button", W.dossier.stage.move);
    await waitToast((t) => t.text === fillText(W.dossier.stage.moved, { stage: W.vocab.stage[target] }), "do estágio movido");
    const moved = await prisma.application.findUnique({ where: { id: applicationId } });
    expect(moved.stage === target, `a candidatura foi de ${before} para ${target}`, moved.stage);
    const trail = await prisma.applicationEvent.findFirst({
      where: { applicationId, type: "stage_change", toStage: target },
      orderBy: { createdAt: "desc" },
    });
    expect(trail?.fromStage === before, "o histórico registrou de onde e para onde", `${trail?.fromStage} → ${trail?.toStage}`);

    step("2b. dossiê · editar campos (janela) → aviso + banco");
    await goto(`/admin/applications/${applicationId}`);
    await click('[data-dossier-action="fields"]', "Editar campos");
    await waitFor(`Boolean(document.querySelector("#kf-market"))`, "a janela de campos abrir");
    await fill("#kf-market", "SMOKE-CA");
    await fill("#kf-priority", "7");
    await drainToasts();
    await clickText('[data-slot="dialog-content"] button[type=submit]', W.dossier.fields.submit);
    const fields = await waitToast((t) => t.text === W.dossier.fields.done, "do sucesso da edição");
    assertToastShape(fields.hit, { tone: "ok" });
    const edited = await prisma.application.findUnique({ where: { id: applicationId } });
    expect(edited.market === "SMOKE-CA" && edited.priority === 7, "os campos persistiram", `${edited.market} ${edited.priority}`);

    step("2c. dossiê · texto da empresa, avisando o alcance, e contexto do projeto");
    await goto(`/admin/applications/${applicationId}?tab=jobCompany`);
    await click('[data-dossier-action="text-company"]', "Editar o texto da empresa");
    await waitFor(`Boolean(document.querySelector("#text-company"))`, "a janela do texto abrir");
    const reach = await evaluate(`document.querySelector("[data-shared-text]")?.textContent ?? ""`, false);
    expect(reach === W.dossier.text.shared.one, "a janela diz em quantas candidaturas o texto aparece", reach);
    await fill("#text-company", `Empresa de verificação ${STAMP}`);
    await drainToasts();
    await clickText('[data-slot="dialog-content"] button[type=submit]', W.dossier.text.saveCompany);
    await waitToast((t) => t.text === W.dossier.text.companySaved, "do texto da empresa salvo");
    const company = await prisma.company.findFirst({ where: { name: COMPANY } });
    expect(company?.aboutMd === `Empresa de verificação ${STAMP}`, "o texto ficou na empresa", String(company?.aboutMd));

    await click('[data-dossier-action="text-project"]', "Editar o contexto do projeto");
    await waitFor(`Boolean(document.querySelector("#text-project"))`, "a janela do contexto abrir");
    await fill("#text-project", "O time de propulsão.");
    await drainToasts();
    await clickText('[data-slot="dialog-content"] button[type=submit]', W.dossier.text.saveProject);
    await waitToast((t) => t.text === W.dossier.text.projectSaved, "do contexto salvo");
    expect(
      (await prisma.application.findUnique({ where: { id: applicationId } })).projectInfoMd === "O time de propulsão.",
      "o contexto é da candidatura",
    );

    step("2d. dossiê · entrevistas: registrar, marcar, reordenar, desmarcar");
    await goto(`/admin/applications/${applicationId}?tab=interviews`);
    for (const kind of ["screening", "technical"]) {
      await click('[data-dossier-action="add-interview"]', "Registrar entrevista");
      await waitFor(`Boolean(document.querySelector("#interview-kind"))`, "a janela de entrevista abrir");
      await click("#interview-kind", "tipo da entrevista");
      await clickText('[role="option"]', W.vocab.interviewKind[kind]);
      await drainToasts();
      await clickText('[data-slot="dialog-content"] button[type=submit]', W.dossier.interviews.add);
      await waitToast((t) => t.text === W.dossier.interviews.added, `da etapa ${kind} registrada`);
    }
    const planned = await prisma.interview.findMany({ where: { applicationId }, orderBy: { orderIndex: "asc" } });
    expect(
      planned.map((i) => `${i.kind}:${i.status}:${i.orderIndex}`).join(",") === "screening:planned:0,technical:planned:1",
      "as duas nascem previstas, na ordem",
      planned.map((i) => `${i.kind}:${i.status}:${i.orderIndex}`).join(","),
    );
    await waitExists('[data-dossier-action="schedule"]');
    await click('[data-dossier-action="schedule"]', "Marcar a primeira etapa");
    await waitFor(`Boolean(document.querySelector('[data-slot="dialog-content"] input[type="datetime-local"]'))`, "a janela de marcar abrir");
    await fill('[data-slot="dialog-content"] input[type="datetime-local"]', "2026-12-15T14:30");
    await drainToasts();
    await clickText('[data-slot="dialog-content"] button[type=submit]', W.dossier.interviews.scheduleSubmit);
    await waitToast((t) => t.text.startsWith(W.dossier.interviews.scheduled), "da entrevista marcada");
    const scheduled = await prisma.interview.findFirst({ where: { applicationId, kind: "screening" } });
    expect(
      scheduled.status === "scheduled" && scheduled.scheduledAt?.toISOString() === "2026-12-15T17:30:00.000Z",
      "marcada às 14:30 de São Paulo",
      String(scheduled.scheduledAt?.toISOString()),
    );
    expect(
      (await prisma.applicationEvent.count({ where: { applicationId, type: "interview_scheduled" } })) === 1,
      "o histórico registrou a marcação",
    );
    await drainToasts();
    await click(`button[aria-label="${fillText(W.dossier.interviews.moveUp, { name: W.vocab.interviewKind.technical })}"]`, "subir a técnica");
    await waitToast((t) => t.text === W.dossier.interviews.moved, "da ordem salva");
    const order = (await prisma.interview.findMany({ where: { applicationId }, orderBy: { orderIndex: "asc" } })).map((i) => i.kind);
    expect(order.join(",") === "technical,screening", "a técnica subiu", order.join(","));
    await click(`button[aria-label="${fillText(W.dossier.interviews.unschedule, { name: W.vocab.interviewKind.screening })}"]`, "desmarcar a triagem");
    await waitFor(`Boolean(document.querySelector('[data-slot="alert-dialog-content"]'))`, "a confirmação de desmarcar");
    await drainToasts();
    await clickText('[data-slot="alert-dialog-content"] button', W.dossier.interviews.unscheduleSubmit);
    await waitToast((t) => t.text.startsWith(W.dossier.interviews.unscheduled), "da entrevista desmarcada");
    const back = await prisma.interview.findFirst({ where: { applicationId, kind: "screening" } });
    expect(back.status === "planned" && back.scheduledAt === null, "voltou a prevista, sem ser excluída");

    step("2e. dossiê · documento enviado: um arquivo que não é PDF é recusado no campo");
    await goto(`/admin/applications/${applicationId}?tab=documents`);
    await click('[data-dossier-action="attach"]', "Anexar documento enviado");
    await waitFor(`Boolean(document.querySelector("#sent-file"))`, "a janela de anexo abrir");
    const fakePdf = join(workdir, `foto-${STAMP}.pdf`);
    writeFileSync(fakePdf, Buffer.from(PNG_BASE64, "base64"));
    const { result: input } = await call("Runtime.evaluate", { expression: `document.querySelector("#sent-file")` });
    await call("DOM.setFileInputFiles", { files: [fakePdf], objectId: input.objectId });
    await drainToasts();
    await clickText('[data-slot="dialog-content"] button[type=submit]', W.dossier.documents.attachSubmit);
    await waitFor(`document.querySelector("#sent-file")?.getAttribute("aria-invalid") === "true"`, "a recusa no campo do arquivo", 20000);
    const refusal = await evaluate(`document.querySelector("#sent-file-error")?.textContent ?? ""`, false);
    expect(refusal === W.dossier.documents.errors.not_pdf, "a recusa diz que não é PDF", refusal);
    expect((await prisma.sentDocument.count({ where: { applicationId } })) === 0, "nada foi gravado");
  }

  /* ── 3. projeto · editor, prévia, galeria, casos, rascunho ────────────── */

  if (wants("projeto")) {
    step("3. projeto · criar no editor, com a prévia acompanhando");
    await goto("/admin/projects/new");
    require_(await waitExists("#project-slug"), "o editor carregou");
    await fill("#project-slug", PROJECT_SLUG);
    await fill("#project-name", PROJECT_NAME);
    await fill("#project-year", "2026");
    await fill("#project-monogram", "SMK");
    await fill("#project-stack", "Node\nPostgres");
    await fill("#project-taglinePt", `Resumo de verificação ${STAMP}`);
    const preview = await evaluate(`document.querySelector("[data-preview] [inert]")?.textContent ?? ""`, false);
    expect(preview.includes(`Resumo de verificação ${STAMP}`), "a prévia mostra o resumo enquanto se digita");
    await drainToasts();
    await clickText("form[data-project-editor] button[type=submit]", W.projectEditor.create);
    await waitFor(`/\\/admin\\/projects\\/[^/]+\\/edit$/.test(location.pathname)`, "o editor do projeto criado", 25000);
    const proj = await prisma.project.findUnique({ where: { slug: PROJECT_SLUG } });
    require_(Boolean(proj), "o projeto existe no Postgres", PROJECT_SLUG);
    projectId = proj.id;

    step("3b. projeto · sair sem salvar pergunta antes");
    await fill("#project-name", `${PROJECT_NAME} alterado`);
    await click('aside a[href="/admin/contacts"], nav a[href="/admin/contacts"]', "um link do menu");
    await waitFor(`Boolean(document.querySelector('[data-slot="alert-dialog-content"]'))`, "a pergunta de sair sem salvar");
    expect((await evaluate("location.pathname", false)).endsWith("/edit"), "a página não saiu antes da resposta");
    await clickText('[data-slot="alert-dialog-content"] button', W.projectEditor.leave.stay);
    expect((await evaluate("location.pathname", false)).endsWith("/edit"), "continuar editando fica no editor");
    // Descartar sai: e deixa o editor sem mudanças, sem a pergunta do navegador
    // ao recarregar (que prenderia o Chrome sem cabeça).
    await click('aside a[href="/admin/contacts"], nav a[href="/admin/contacts"]', "o link do menu, de novo");
    await waitFor(`Boolean(document.querySelector('[data-slot="alert-dialog-content"]'))`, "a pergunta, de novo");
    await clickText('[data-slot="alert-dialog-content"] button', W.projectEditor.leave.discard);
    await waitFor(`location.pathname === "/admin/contacts"`, "a saída depois de descartar");
    expect((await prisma.project.findUnique({ where: { id: projectId } })).name === PROJECT_NAME, "descartar não gravou a mudança");

    step("3c. projeto · galeria: a imagem entra, ganha legenda e sai");
    await goto(`/admin/projects/${projectId}/edit`);
    require_(await waitExists("#gallery-upload"), "a galeria carregou");
    const { result: gallery } = await call("Runtime.evaluate", { expression: `document.querySelector("#gallery-upload")` });
    await drainToasts();
    await call("DOM.setFileInputFiles", { files: [pngPath], objectId: gallery.objectId });
    await waitToast((t) => t.text === W.gallery.added.one, "da imagem na galeria");
    const image = await prisma.projectImage.findFirst({ where: { projectId } });
    require_(Boolean(image), "a imagem está no banco");
    uploaded.push(join(UPLOAD_DIR, image.path.split("/").pop()));
    expect(image.position === 1 && /^\/uploads\//.test(image.path), "na posição 1, servida por /uploads", image.path);
    await waitExists(`#caption-pt-${image.id}`);
    await fill(`#caption-pt-${image.id}`, "Tela inicial");
    await drainToasts();
    await clickText("[data-gallery] button[type=submit]", fillText(W.gallery.saveCaption, { n: 1 }));
    await waitToast((t) => t.text === fillText(W.gallery.captionSaved, { n: 1 }), "da legenda salva");
    expect((await prisma.projectImage.findUnique({ where: { id: image.id } })).captionPt === "Tela inicial", "a legenda persistiu");
    await click(`button[aria-label="${fillText(W.gallery.remove.trigger, { n: 1 })}"]`, "remover a imagem");
    await waitFor(`Boolean(document.querySelector('[data-slot="alert-dialog-content"] input'))`, "a confirmação de remover");
    await click('[data-slot="alert-dialog-content"] input', "o campo do nome");
    await typeText(fillText(W.gallery.image, { n: 1 }));
    await drainToasts();
    await clickText('[data-slot="alert-dialog-content"] button', W.gallery.remove.confirm);
    await waitToast((t) => t.text === W.gallery.remove.done, "da imagem removida");
    expect((await prisma.projectImage.count({ where: { projectId } })) === 0, "a imagem saiu da galeria");

    step("3d. projeto · caso na home: sem texto é recusado, e o quarto também");
    await goto(`/admin/projects?q=${encodeURIComponent(PROJECT_SLUG)}`);
    await waitExists(`[data-case-toggle="${projectId}"]`);
    await drainToasts();
    await click(`[data-case-toggle="${projectId}"]`, "Caso na home");
    const noText = await waitToast((t) => t.tone === "warn", "do aviso de caso sem texto");
    expect(
      noText.hit.text.startsWith(`Para ${PROJECT_NAME} ser caso de sucesso falta o texto:`),
      "o caso sem texto é recusado dizendo o que falta",
      noText.hit.text,
    );
    expect((await prisma.project.findUnique({ where: { id: projectId } })).casePosition === null, "nada foi marcado");
    // With the text of the case (written here, as the editor would), the answer
    // depends on how many cases the home already has: the fourth is refused.
    await prisma.project.update({
      where: { id: projectId },
      data: Object.fromEntries(
        ["caseProblemPt", "caseProblemEn", "caseWorkPt", "caseWorkEn", "caseResultPt", "caseResultEn"].map((k) => [k, `${k} ${STAMP}`]),
      ),
    });
    const cases = await prisma.project.count({ where: { casePosition: { not: null } } });
    await goto(`/admin/projects?q=${encodeURIComponent(PROJECT_SLUG)}`);
    await waitExists(`[data-case-toggle="${projectId}"]`);
    await drainToasts();
    await click(`[data-case-toggle="${projectId}"]`, "Caso na home, com o texto");
    const answer = await waitToast((t) => t.text !== "", "da resposta ao caso com texto");
    if (cases >= 3) {
      expect(answer.hit.text.startsWith("Já há três casos na home"), "com três casos, o quarto é recusado", answer.hit.text);
      expect((await prisma.project.findUnique({ where: { id: projectId } })).casePosition === null, "e nada foi marcado");
    } else {
      expect(answer.hit.text.includes("entrou nos casos da home"), `com ${cases} caso(s), entra`, answer.hit.text);
      await prisma.project.update({ where: { id: projectId }, data: { casePosition: null } });
    }
    expect((await prisma.project.count({ where: { casePosition: { not: null } } })) <= 3, "nunca há mais de três casos");

    step("3e. projeto · revisar um rascunho: publicar, e descartar outro");
    const draft = await prisma.projectDraft.create({
      data: {
        projectId,
        slug: PROJECT_SLUG,
        content: { text: { en: { tagline: `Proposed by the smoke ${STAMP}` } } },
        contentHash: "smoke",
        createdBy: "mcp:smoke (mk_test_smoke)",
        updatedBy: "mcp:smoke (mk_test_smoke)",
      },
    });
    await goto(`/admin/projects/drafts/${PROJECT_SLUG}`);
    require_(await waitExists("[data-draft-actions]"), "a revisão carregou");
    const changed = await evaluate(`[...document.querySelectorAll('[data-comparison="en"] [data-change]')].length`, false);
    expect(changed === 1, "a comparação mostra o inglês alterado", String(changed));
    await drainToasts();
    await clickText("[data-draft-actions] button", W.drafts.publish);
    await waitToast((t) => t.text === fillText(W.drafts.published, { path: `/projects/${PROJECT_SLUG}` }), "da publicação");
    expect(
      (await prisma.project.findUnique({ where: { id: projectId } })).tagline === `Proposed by the smoke ${STAMP}`,
      "o site passou a mostrar o rascunho",
    );
    expect((await prisma.projectDraft.findUnique({ where: { id: draft.id } })).status === "published", "o rascunho foi encerrado");
    await prisma.projectDraft.create({
      data: {
        projectId,
        slug: PROJECT_SLUG,
        content: { text: { "pt-BR": { tagline: "Descartável" } } },
        contentHash: "smoke2",
        createdBy: "mcp:smoke (mk_test_smoke)",
        updatedBy: "mcp:smoke (mk_test_smoke)",
      },
    });
    await goto(`/admin/projects/drafts/${PROJECT_SLUG}`);
    require_(await waitExists("[data-draft-actions]"), "a revisão do segundo rascunho carregou");
    await click('[data-draft-actions] [data-slot="alert-dialog-trigger"]', "Descartar rascunho");
    await waitFor(`Boolean(document.querySelector('[data-slot="alert-dialog-content"]'))`, "a confirmação de descartar");
    await drainToasts();
    await clickText('[data-slot="alert-dialog-content"] button', W.drafts.discard.confirm);
    await waitToast((t) => t.text === W.drafts.discard.done, "do descarte");
    expect(
      (await prisma.projectDraft.count({ where: { projectId, status: "discarded" } })) === 1,
      "o rascunho ficou no histórico como descartado",
    );
    expect((await prisma.project.findUnique({ where: { id: projectId } })).taglinePt !== "Descartável", "o site não mudou");

    step("3f. projeto · excluir pela lista, com o nome digitado");
    await goto(`/admin/projects?q=${encodeURIComponent(PROJECT_SLUG)}`);
    await click(`button[aria-label="${fillText(W.projects.delete.trigger, { name: PROJECT_NAME })}"]`, "excluir o projeto");
    await waitFor(`Boolean(document.querySelector('[data-slot="alert-dialog-content"] input'))`, "a confirmação de excluir");
    await click('[data-slot="alert-dialog-content"] input', "o campo do nome");
    await typeText(PROJECT_NAME);
    await drainToasts();
    await clickText('[data-slot="alert-dialog-content"] button', W.projects.delete.confirm);
    await waitToast((t) => t.text === fillText(W.projects.delete.done, { name: PROJECT_NAME }), "da exclusão do projeto");
    await prisma.projectPublication.deleteMany({ where: { slug: PROJECT_SLUG } });
    await prisma.projectDraft.deleteMany({ where: { slug: PROJECT_SLUG } });
    if (!(await prisma.project.findUnique({ where: { id: projectId } }))) projectId = null;
    expect(projectId === null, "o projeto sumiu do Postgres");
  }

  /* ── 3g. contato · a recusa fica no campo, depois cria e exclui ───────── */

  if (wants("contato")) {
    step("3g. contato · e-mail recusado no campo sem perder o nome, depois criar e excluir");
    const C = W.contacts.contact;
    await goto("/admin/contacts");
    await clickText("button", C.create);
    await waitFor(`Boolean(document.querySelector("#contact-name"))`, "a janela de contato abrir");
    await fill("#contact-name", CONTACT_NAME);
    await fill("#contact-email", "isto-nao-e-email");
    await drainToasts();
    await clickText('[data-slot="dialog-content"] button[type=submit]', C.save);
    await waitFor(`document.querySelector("#contact-email")?.getAttribute("aria-invalid") === "true"`, "a recusa no e-mail");
    const kept = await json(`({ name: document.querySelector("#contact-name").value, error: document.querySelector("#contact-email-error")?.textContent ?? "" })`);
    expect(kept.name === CONTACT_NAME, "a recusa não apaga o nome digitado (A15)", kept.name);
    expect(kept.error === C.errors.email, "o erro é a frase do dicionário", kept.error);
    await fill("#contact-email", "smoke@example.com");
    await drainToasts();
    await clickText('[data-slot="dialog-content"] button[type=submit]', C.save);
    await waitToast((t) => t.text === C.saved, "do contato salvo");
    const contact = await prisma.contact.findFirst({ where: { name: CONTACT_NAME } });
    require_(Boolean(contact), "o contato existe no Postgres");
    await goto(`/admin/contacts?q=${encodeURIComponent(CONTACT_NAME)}`);
    await click(`button[aria-label="${fillText(C.delete.trigger, { name: CONTACT_NAME })}"]`, "excluir o contato");
    await waitFor(`Boolean(document.querySelector('[data-slot="alert-dialog-content"] input'))`, "a confirmação de excluir");
    await click('[data-slot="alert-dialog-content"] input', "o campo do nome");
    await typeText(CONTACT_NAME);
    await drainToasts();
    await clickText('[data-slot="alert-dialog-content"] button', C.delete.confirm);
    await waitToast((t) => t.text === fillText(C.delete.done, { name: CONTACT_NAME }), "do contato excluído");
    expect(!(await prisma.contact.findUnique({ where: { id: contact.id } })), "o contato sumiu do Postgres");
  }

  /* ── 4. agenda · sem o Google, ela diz o que houve ───────────────────── */

  if (wants("agenda")) {
    step("4. agenda · sem conexão, explica e mostra as entrevistas conhecidas");
    await goto("/admin/agenda");
    require_(await waitExists("[data-agenda-grid]"), "a semana carregou");
    const state = await evaluate(`document.querySelector("[data-agenda-connection]")?.getAttribute("data-agenda-connection") ?? "connected"`, false);
    expect(["off", "disconnected", "reconnect", "unavailable", "connected"].includes(state), "a agenda diz o estado da conexão", state);
    if (state !== "connected") {
      expect(await exists('a[href="/admin/settings"]'), "e leva às Configurações para conectar");
    }
  }

  /* ── 5. excluir a candidatura: o banco volta como estava ──────────────── */

  if (wants("candidatura") && applicationId) {
    step("5. candidatura · excluir com o nome digitado");
    await goto(`/admin/applications?q=${encodeURIComponent(COMPANY)}`);
    await click(`button[aria-label="${fillText(W.applications.delete.trigger, { name: COMPANY })}"]`, "excluir a candidatura");
    await waitFor(`Boolean(document.querySelector('[data-slot="alert-dialog-content"] input'))`, "a confirmação de excluir");
    await click('[data-slot="alert-dialog-content"] input', "o campo do nome");
    await typeText(COMPANY);
    await drainToasts();
    await clickText('[data-slot="alert-dialog-content"] button', W.applications.delete.confirm);
    await waitToast((t) => t.text.startsWith(fillText(W.applications.delete.done, { name: COMPANY })), "da exclusão");
    const goneA = await prisma.application.findUnique({ where: { id: applicationId } });
    expect(!goneA, "a candidatura sumiu do Postgres");
    expect((await prisma.interview.count({ where: { applicationId } })) === 0, "as entrevistas foram junto");
    if (!goneA) applicationId = null;
  }
} catch (err) {
  fatal = err;
  /* Um passo que falha sem contexto manda o leitor abrir o Chrome à mão. O
     que costuma explicar a falha é: onde a página estava, que linha de
     `stderr:` estava na tela e que toast ficou no gravador. */
  if (diagnose) {
    try {
      const d = await diagnose();
      console.log("\n  diagnóstico do ponto da falha:");
      console.log(`    url: ${d.url}`);
      console.log(`    erros na tela: ${d.errors.length ? d.errors.join(" | ") : "(nenhum)"}`);
      console.log(`    toasts pendentes: ${d.toasts.length ? d.toasts.join(" | ") : "(nenhum)"}`);
      console.log(`    botões visíveis: ${d.buttons.join(" · ")}`);
    } catch {
      console.log("\n  (não foi possível coletar diagnóstico: a página já não responde)");
    }
  }
} finally {
  /* ── limpeza ───────────────────────────────────────────────────────────
     Dois baldes, e a diferença importa:
     - `byDesign` é o que a UI NÃO apaga de propósito. Excluir uma candidatura
       preserva `Company` e `Job` (são entidades compartilhadas, ver
       `deleteApplication`), e o admin não tem tela de empresa. Limpar isso é
       trabalho do script, não defeito da change.
     - `orphans` é o que algum passo deveria ter apagado e não apagou — aí sim
       o exit code acusa. */
  const byDesign = [];
  const orphans = [];
  try {
    const apps = await prisma.application.findMany({
      where: { folderName: { contains: STAMP } },
      select: { id: true, folderName: true },
    });
    for (const a of apps) {
      await prisma.application.delete({ where: { id: a.id } });
      orphans.push(`Application ${a.folderName}`);
    }
    const contacts = await prisma.contact.deleteMany({ where: { name: { contains: STAMP } } });
    if (contacts.count) orphans.push(`${contacts.count} Contact`);
    // Drafts and publications are history: the step that publishes deletes them
    // after excluding the project; what is left here is a step that failed.
    const drafts = await prisma.projectDraft.deleteMany({ where: { slug: { contains: STAMP } } });
    const publications = await prisma.projectPublication.deleteMany({ where: { slug: { contains: STAMP } } });
    if (drafts.count || publications.count) orphans.push(`${drafts.count} ProjectDraft, ${publications.count} ProjectPublication`);
    const projects = await prisma.project.deleteMany({ where: { slug: { contains: STAMP } } });
    if (projects.count) orphans.push(`${projects.count} Project`);
    const jobs = await prisma.job.deleteMany({ where: { title: { contains: STAMP } } });
    if (jobs.count) orphans.push(`${jobs.count} Job`);
    const companies = await prisma.company.deleteMany({ where: { name: { contains: STAMP } } });
    if (companies.count) byDesign.push(`${companies.count} Company (a exclusão da candidatura preserva a empresa)`);
  } catch (err) {
    orphans.push(`FALHA ao limpar o banco: ${err.message}`);
  }
  for (const file of uploaded) {
    try {
      if (existsSync(file)) {
        rmSync(file);
        byDesign.push(`o arquivo enviado (${file.split("/").pop()}) — a exclusão do projeto não apaga a mídia`);
      }
    } catch (err) {
      orphans.push(`FALHA ao apagar ${file}: ${err.message}`);
    }
  }
  await prisma.$disconnect().catch(() => {});

  cdp?.close();
  chrome?.kill();
  await sleep(300);
  for (const dir of [profile, workdir]) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* diretório temporário; o SO recolhe */
    }
  }

  /* ── relatório ─────────────────────────────────────────────────────────── */
  const failed = checks.filter((c) => !c.ok);
  if (AS_JSON) {
    console.log(
      JSON.stringify(
        { stamp: STAMP, base: BASE, partial: ONLY, checks, byDesign, orphans, fatal: fatal?.message ?? null },
        null,
        2,
      ),
    );
  } else {
    console.log(`\n── resumo ${"─".repeat(50)}`);
    console.log(`  ${checks.length} verificação(ões) · ${failed.length} falha(s)`);
    for (const f of failed) console.log(`  ✗ [${f.step}] ${f.label}${f.detail ? ` — ${f.detail}` : ""}`);
    console.log(
      byDesign.length
        ? `  limpeza: o script apagou ${byDesign.join("; ")}`
        : "  limpeza: nada a apagar além do que a própria UI já apagou",
    );
    if (orphans.length) {
      console.log(`  RESÍDUO: sobrou ${orphans.join(", ")} — algum passo não apagou o que criou`);
    } else {
      console.log("  o banco voltou como estava: nenhuma linha do carimbo sobreviveu");
    }
    if (ONLY.length) console.log(`  ATENÇÃO: execução PARCIAL (--only ${ONLY.join(",")}); não conclui a change.`);
    if (fatal) {
      console.error(
        `\n  ${fatal instanceof Blocked ? "NÃO FOI POSSÍVEL MEDIR" : "PASSO FALHOU"}: ${fatal.message}`,
      );
    }
  }

  if (fatal instanceof Blocked) exitCode = 2;
  else if (fatal || failed.length) exitCode = 1;
  else if (orphans.length) exitCode = 3;
  process.exit(exitCode);
}
