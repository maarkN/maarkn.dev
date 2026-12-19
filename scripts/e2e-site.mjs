#!/usr/bin/env node
/**
 * A régua de ponta a ponta do site público: o que só se sabe com a página
 * servida, hidratada e rolada de verdade.
 *
 * Mesma mecânica de scripts/a11y-admin-axe.mjs: Chrome headless por CDP,
 * WebSocket nativo do Node, zero dependência nova. A lista do que precisa
 * estar coberto ao fim do rebranding é docs/design/verificacoes.md; cada
 * change `rebrand-*` acrescenta os seus casos em CASES.
 *
 *   pnpm build && pnpm start              # 5050, sem DATABASE_URL serve
 *   node scripts/e2e-site.mjs             # ou: pnpm test:e2e
 *   … --width 390 --height 844            # viewport estreita
 *   … --only cli:percurso                 # só os casos cujo nome contém isso
 *   … --only cli-lang                     # a paleta e a fonte na troca de idioma
 *   … --only projects:                    # a lista e o detalhe dos projetos
 *   … --projects-db                       # também a galeria: o site servido com
 *                                         # o Postgres em que
 *                                         # scripts/e2e-projects-fixtures.mjs
 *                                         # deu imagens a um projeto
 *   … --only career-anchor                # a âncora do documento não gruda na página
 *   … --only career:                      # a carreira: linha do tempo, lista e janela
 *   … --only summary:                     # o resumo: leitura, cópia, impressão
 *   … --only notes: / links: / pages:     # as notas, os links, e a aparência de todas
 *   … --only tech:                        # os logos de tecnologia, onde aparecem
 *   … --only cmd-deeplink                 # `cd ~` depois de carregar `?cmd=`
 *   … --only theme:                       # o primeiro quadro: movimento do N1, paleta da Versão CLI
 *   … --only topo: / rodapé:              # o topo e o rodapé do N1, o menu do celular
 *   … --only busca: / idioma: / passagem: # a busca, a troca de idioma, a passagem entre páginas
 *   … --only home:                        # a home: seções, âncoras, contato, fixação (T10)
 *   … --only n1:                          # o N1: orçamento da home, som no clique, home parada
 *   … --only garagem:                     # o telefone: demos fora da carga, abrir e fechar, visor ampliado
 *   … --only n1-career:                   # o fim da home do N1: Trajetória, piloto, hangar, Resumo
 *   … --only n1-rádio:                    # o Rádio: fora da carga, entradas, teclado, rede, celular
 *   … --only n1-páginas:                  # as páginas internas no N1: sem holograma, janela, resumo A4
 *   … --only identidade:                  # a cor da barra, o título e os ícones
 *   … --only indexação:                   # sitemap, canônico, hreflang, prévia e dados estruturados
 *   … --only endereços:                   # os endereços de antes do rebranding
 *   … --only auditoria:                   # axe em cada tipo de página, nos dois idiomas
 *   … --holo                              # só a referência do holograma, que
 *                                         # não vai para produção: precisa de
 *                                         # HOLO_REFERENCE=1 pnpm build
 *   … --holo --shots <pasta>              # também grava as capturas
 *   … --admin                             # só o backoffice: precisa do Postgres,
 *                                         # de ADMIN_EMAIL e de ADMIN_PASSWORD
 *   … --verbose                           # lista também o que passou
 *   … --json
 *
 * E2E_BASE troca o endereço, CHROME_PATH o navegador, CDP_PORT a porta.
 *
 * Sai 0 quando tudo passou, 1 quando alguma asserção falhou e 2 quando nada
 * pôde ser medido (servidor fora do ar, Chrome ausente, `--only` sem caso).
 * Página que não responde 200 e caso sem nenhuma asserção são FALHA: uma
 * página 404 não tem erro nenhum e passaria por limpa.
 *
 * Não roda no CI (.github/workflows/pr.yml): a corrida, o voo e os quadros
 * medidos dependem de navegador com GPU. Pelo mesmo motivo, e ao contrário dos
 * scripts de acessibilidade, o Chrome aqui sobe SEM `--disable-gpu`.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { adminCases } from "./e2e-admin.mjs";
import { auditCases } from "./e2e-audit.mjs";
import { chromeCases } from "./e2e-chrome.mjs";
import { cliLookCases } from "./e2e-cli-look.mjs";
import { holoCases } from "./e2e-holo.mjs";
import { homeCases } from "./e2e-home.mjs";
import { n1Cases } from "./e2e-n1.mjs";
import { n1RaceCases } from "./e2e-n1-race.mjs";
import { garageCases } from "./e2e-n1-garage.mjs";
import { talkCases } from "./e2e-n1-talk.mjs";
import { flightCases } from "./e2e-n1-flight.mjs";
import { n1CareerCases } from "./e2e-n1-career.mjs";
import { radioCases } from "./e2e-n1-radio.mjs";
import { n1PageCases } from "./e2e-n1-pages.mjs";
import { pageCases } from "./e2e-pages.mjs";
import { projectCases } from "./e2e-projects.mjs";
import { seoCases } from "./e2e-seo.mjs";
import { techCases } from "./e2e-tech.mjs";
import { themeCases } from "./e2e-theme.mjs";

const CHROME =
  process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = Number(process.env.CDP_PORT ?? 9335);
const BASE = process.env.E2E_BASE ?? "http://localhost:5050";

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  const next = i === -1 ? undefined : argv[i + 1];
  return next && !next.startsWith("--") ? next : fallback;
};
const WIDTH = Number(flag("width", 1440));
const HEIGHT = Number(flag("height", 900));
const ONLY = flag("only", null);
const AS_JSON = argv.includes("--json");
const VERBOSE = argv.includes("--verbose");
const HOLO = argv.includes("--holo");
const ADMIN = argv.includes("--admin");
const PROJECTS_DB = argv.includes("--projects-db");
const SHOTS = flag("shots", null);

/* ── os casos ────────────────────────────────────────────────────────────── */

/**
 * A Versão CLI: termina o boot, imprime cada bloco de conteúdo pelo menu e
 * percorre a tela do topo ao fim com a roda do mouse. Quem rola é o `main`; o
 * documento é travado (`html:has([data-terminal-route])`).
 */
const CONTENT_COMMANDS = ["whoami", "experience", "skills", "projects", "writing", "contact"];

async function walkTerminal(page, t, locale) {
  await page.open(`/${locale}/terminal`);
  await page.waitFor(`!document.querySelector("[data-boot]")`, "o boot terminar");

  t.equal(await page.evaluate(`document.documentElement.lang`), locale, "idioma do documento");
  t.equal(await page.evaluate(`document.querySelectorAll("h1").length`), 1, "um único h1");
  t.ok(
    (await page.evaluate(`document.querySelectorAll('nav[aria-label="sitemap"] a[href]').length`)) > 0,
    "a saída inicial traz os links das páginas internas",
  );

  for (const name of CONTENT_COMMANDS) {
    const before = await page.evaluate(`document.querySelectorAll("main section").length`);
    await page.click(`nav button[data-cmd="${name}"]`);
    /* O nome acessível do bloco ("output of skills", "saída de skills") sai do
       dicionário; o que não muda com o idioma é o nome do comando no fim. */
    const printed = await page
      .waitFor(
        `(() => {
          const blocks = document.querySelectorAll("main section");
          const last = blocks[blocks.length - 1];
          return blocks.length === ${before + 1}
            && (last.getAttribute("aria-label") || "").endsWith(${JSON.stringify(` ${name}`)})
            && last.children.length > 1;
        })()`,
        `o bloco de ${name}`,
        5000,
      )
      .then(() => true, () => false);
    t.ok(printed, `o menu imprime o bloco de ${name}`);
  }

  const start = await page.scroll({ within: "main", to: "top" });
  t.ok(start.max > 0, "há o que rolar", `scrollHeight − clientHeight = ${start.max}`);
  t.equal(start.top, 0, "a rolagem chega ao topo");
  t.ok(await page.inView("h1", "main"), "no topo, o h1 está à vista");

  const seen = new Set();
  const end = await page.scroll({
    within: "main",
    to: "bottom",
    onStep: async () => {
      const visible = await page.evaluate(
        `(() => {
          const box = document.querySelector("main").getBoundingClientRect();
          return [...document.querySelectorAll("main section")].flatMap((el, i) => {
            const r = el.getBoundingClientRect();
            return r.bottom > box.top && r.top < box.bottom ? [i] : [];
          });
        })()`,
      );
      for (const i of visible) seen.add(i);
    },
  });
  t.ok(end.max - end.top <= 1, "a rolagem chega ao fim", `faltam ${end.max - end.top}px`);
  t.equal(
    seen.size,
    await page.evaluate(`document.querySelectorAll("main section").length`),
    "todo bloco passou pela tela",
  );
  t.ok(await page.inView("main label[for=cmd]", "main"), "no fim, o prompt está à vista");
  t.equal((await page.scrollState(null)).top, 0, "o documento não rolou junto");

  const doc = await page.evaluate(`document.documentElement.scrollWidth`);
  t.ok(doc <= WIDTH + 1, "sem rolagem horizontal", `${doc}px em ${WIDTH}`);
  t.equal(page.errors, [], "nenhum erro no console");
}

/**
 * O endereço pedido é o endereço aberto (terminal-navigation). O roteador
 * guarda a rota carregada com a URL do documento, âncora incluída: no Next
 * 16.2.4, depois de uma carga direta de `/career#nectar-crm`, o `cd ..` de um
 * caso voltava a `/career#nectar-crm`, rolado até a experiência. O `cd ..`
 * saiu com o chrome de terminal (`rebrand-06-career-and-pages`); o mesmo
 * caminho é ir a outra página e voltar à carreira por um link.
 *
 * `by` diz como o visitante segue os links: `mouse`, ou `teclado` (Tab e Enter).
 */
const ANCHOR = "nectar-crm";

/** O endereço como a barra do navegador o mostra, sem a origem. */
const HERE = `location.pathname + location.search + location.hash`;

/**
 * A âncora está à vista, logo abaixo do que cobre o topo (o `scroll-padding-top`
 * do documento no N1, `--site-top`, mais o `scroll-margin-top` dela), ou a
 * página não rola até ela.
 */
const AT_ANCHOR = `(() => {
  const el = document.getElementById(${JSON.stringify(ANCHOR)});
  if (!el) return false;
  const top = el.getBoundingClientRect().top;
  const doc = document.scrollingElement;
  const atEnd = doc.scrollTop >= doc.scrollHeight - doc.clientHeight - 1;
  const margin = (parseFloat(getComputedStyle(el).scrollMarginTop) || 0) + (parseFloat(getComputedStyle(doc).scrollPaddingTop) || 0);
  return top >= 0 && top < innerHeight / 2 && (Math.abs(top - margin) <= 2 || atEnd);
})()`;

/** O link já responde ao roteador: antes de hidratar, o clique recarregaria o documento. */
const linkReady = (page, selector) =>
  page.waitFor(
    `(() => {
      const a = document.querySelector(${JSON.stringify(selector)});
      return !!a && Object.keys(a).some((k) => k.startsWith("__reactProps"));
    })()`,
    `${selector} hidratar`,
  );

/** O documento parou de rolar: sem movimento reduzido, a rolagem é suave (`globals.css`). */
async function scrollStopped(page) {
  let last = (await page.scrollState(null)).top;
  for (let still = 0, i = 0; still < 4 && i < 60; i++) {
    await sleep(50);
    const now = (await page.scrollState(null)).top;
    still = now === last ? still + 1 : 0;
    last = now;
  }
}

/**
 * Pelo teclado, o Enter só vem quando o link com foco parou na tela, como
 * para quem o vê: o Tab rola até ele, e um Enter no meio dessa rolagem suave
 * deixaria o navegador terminá-la por cima da página nova.
 */
async function follow(page, selector, by) {
  await linkReady(page, selector);
  if (by === "mouse") return page.click(selector);
  const focused = `document.activeElement === document.querySelector(${JSON.stringify(selector)})`;
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(focused)) {
      await scrollStopped(page);
      return page.press("Enter");
    }
    await page.press("Tab");
  }
  throw new Error(`o Tab não chegou a ${selector}`);
}

/**
 * A rota trocou, o roteador teve tempo de reescrever a URL e a rolagem parou:
 * sem movimento reduzido, a subida ao topo leva alguns quadros.
 */
async function arrivedAt(page, path, ready) {
  await page.waitFor(`location.pathname === ${JSON.stringify(path)} && (${ready})`, path);
  await sleep(500);
  await scrollStopped(page);
}

/** Carrega `/career#nectar-crm`, como quem segue um link de fora. */
async function openAnchor(page, t, { locale, motion }) {
  const list = `/${locale}/career`;
  await page.prefer({ motion });
  await page.open(`${list}#${ANCHOR}`);
  const landed = await page.waitFor(AT_ANCHOR, "a experiência à vista", 5000).then(() => true, () => false);
  t.ok(landed, `${list}#${ANCHOR} abre na experiência`);
  await page.evaluate(`window.__sameDocument = true`);
  return { list, listed: `!!document.getElementById(${JSON.stringify(ANCHOR)})` };
}

/** Volta à carreira: a âncora do documento não vai junto com o link de volta. */
async function anchorStaysBehind(page, t, options) {
  const { list, listed } = await openAnchor(page, t, options);
  const projects = `/${options.locale}/projects`;
  await follow(page, `footer a[href="${projects}"]`, options.by);
  await arrivedAt(page, projects, `!!document.querySelector("main h1")`);
  await follow(page, `footer a[href="${list}"]`, options.by);
  await arrivedAt(page, list, listed);
  t.ok(await page.evaluate(`window.__sameDocument === true`), "as duas páginas foram do roteador, sem recarregar");
  t.equal(await page.evaluate(HERE), list, `o link abre ${list}, sem âncora`);
  t.equal(await page.evaluate(`Math.round(document.scrollingElement.scrollTop)`), 0, "e no topo");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Voltar do navegador: a âncora de onde se saiu volta com ele. */
async function anchorComesBack(page, t, options) {
  const { list, listed } = await openAnchor(page, t, options);
  const item = `${list}/${ANCHOR}`;
  /* O nome da empresa, na lista, é o link da experiência; a barra da linha do tempo leva ao mesmo. */
  await follow(page, `main ol[class*=list] h3 a[href="${item}"]`, options.by);
  await arrivedAt(page, item, `!!document.querySelector("dialog[open]")`);
  await page.back();
  await arrivedAt(page, list, `${listed} && !document.querySelector("dialog[open]")`);
  t.ok(await page.evaluate(`window.__sameDocument === true`), "o botão voltar ficou no mesmo documento");
  t.equal(await page.evaluate(HERE), `${list}#${ANCHOR}`, `voltar da experiência devolve ${list}#${ANCHOR}`);
  t.ok(await page.evaluate(AT_ANCHOR), "com a experiência à vista");
  t.equal(page.errors, [], "nenhum erro no console");
}

/**
 * O contorno da Versão CLI para o mesmo mal (change arquivada
 * `terminal-09-navigation-deeplink-state`): depois de uma carga direta de
 * `?cmd=skills`, `cd ~` abre a home da Versão CLI (`/{lang}/terminal`) limpa.
 */
async function deeplinkThenHome(page, t, locale) {
  const home = `/${locale}/terminal`;
  await page.open(`${home}?cmd=skills`);
  await page.waitFor(`!document.querySelector("[data-boot]")`, "o boot terminar");
  const printed = await page
    .waitFor(
      `[...document.querySelectorAll("main section")].some((el) => (el.getAttribute("aria-label") || "").endsWith(" skills"))`,
      "o bloco de skills",
      5000,
    )
    .then(() => true, () => false);
  t.ok(printed, "?cmd=skills imprime o bloco de skills");

  await page.evaluate(`window.__sameDocument = true`);
  await page.evaluate(`document.querySelector("#cmd").focus()`);
  await page.type("cd ~");
  await page.press("Enter");
  await page.waitFor(`location.search === ""`, `${home} sem ?cmd`, 5000).catch(() => {});
  await sleep(500);
  t.equal(await page.evaluate(HERE), home, `cd ~ abre ${home}, sem ?cmd`);
  t.ok(await page.evaluate(`window.__sameDocument === true`), "sem recarregar o documento");
  t.equal(page.errors, [], "nenhum erro no console");
}

const CASES = HOLO
  ? holoCases({ shots: SHOTS, width: WIDTH })
  : ADMIN
  ? adminCases({ width: WIDTH, height: HEIGHT })
  : [
      ...["en", "pt-BR"].map((locale) => ({
        name: `cli:percurso:${locale}`,
        run: (page, t) => walkTerminal(page, t, locale),
      })),
      ...projectCases({ width: WIDTH, db: PROJECTS_DB }),
      ...techCases(),
      ...pageCases({ width: WIDTH }),
      ...["en", "pt-BR"].flatMap((locale) =>
        ["mouse", "teclado"].flatMap((by) =>
          [
            { motion: "no-preference", label: "" },
            { motion: "reduce", label: " · movimento reduzido" },
          ].flatMap(({ motion, label }) => [
            {
              name: `career-anchor:link ${by} ${locale}${label}`,
              run: (page, t) => anchorStaysBehind(page, t, { locale, by, motion }),
            },
            {
              name: `career-anchor:voltar ${by} ${locale}${label}`,
              run: (page, t) => anchorComesBack(page, t, { locale, by, motion }),
            },
          ]),
        ),
      ),
      ...["en", "pt-BR"].map((locale) => ({
        name: `cmd-deeplink:${locale}`,
        run: (page, t) => deeplinkThenHome(page, t, locale),
      })),
      ...themeCases,
      ...chromeCases({ width: WIDTH, height: HEIGHT }),
      ...homeCases({ width: WIDTH }),
      ...n1Cases(),
      ...n1RaceCases(),
      ...garageCases(),
      ...talkCases(),
      ...flightCases(),
      ...n1CareerCases(),
      ...radioCases(),
      ...n1PageCases(),
      ...cliLookCases,
      ...seoCases({ base: BASE, width: WIDTH }),
      ...auditCases,
    ];

/* ── asserções ───────────────────────────────────────────────────────────── */

/** Anota em vez de lançar: um caso diz tudo o que está errado de uma vez. */
function createChecks() {
  const checks = [];
  return {
    checks,
    ok(condition, label, detail = "") {
      checks.push({ label, passed: Boolean(condition), detail });
    },
    equal(actual, expected, label) {
      const a = JSON.stringify(actual);
      const b = JSON.stringify(expected);
      checks.push({ label, passed: a === b, detail: a === b ? "" : `esperado ${b}, veio ${a}` });
    },
  };
}

/* ── CDP mínimo (o helper dos scripts de acessibilidade, mais eventos) ───── */

function connect(url) {
  const ws = new WebSocket(url);
  const pending = new Map();
  const listeners = new Set();
  let id = 0;
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener("open", () => resolve());
    ws.addEventListener("error", (e) => reject(new Error(`websocket: ${e.message ?? "erro"}`)));
  });
  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (msg.method) {
      for (const listener of [...listeners]) listener(msg);
      return;
    }
    const slot = pending.get(msg.id);
    if (!slot) return;
    pending.delete(msg.id);
    if (msg.error) slot.reject(new Error(`${slot.method}: ${msg.error.message}`));
    else slot.resolve(msg.result);
  });
  return {
    ready,
    close: () => ws.close(),
    on(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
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

async function browserWebSocketUrl(chrome) {
  for (let i = 0; i < 200; i++) {
    if (chrome.failure) throw new Error(`Chrome não subiu (${CHROME}): ${chrome.failure}`);
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      const json = await res.json();
      if (json.webSocketDebuggerUrl) return json.webSocketDebuggerUrl;
    } catch {
      /* ainda subindo */
    }
    await sleep(100);
  }
  throw new Error(`Chrome não abriu a porta de depuração ${PORT} em 20s`);
}

/* ── a página ────────────────────────────────────────────────────────────── */

/**
 * Uma aba em contexto próprio: `sessionStorage`, cookies e cache de um caso
 * não chegam ao seguinte.
 */
async function createPage(cdp) {
  const { browserContextId } = await cdp.send("Target.createBrowserContext");
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  const call = (method, params) => cdp.send(method, params, sessionId);

  const errors = [];
  let response = null;
  const off = cdp.on((msg) => {
    if (msg.sessionId !== sessionId) return;
    const p = msg.params;
    if (msg.method === "Runtime.exceptionThrown") {
      errors.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text);
    } else if (msg.method === "Runtime.consoleAPICalled" && p.type === "error") {
      errors.push(p.args.map((a) => a.value ?? a.description ?? a.type).join(" "));
    } else if (msg.method === "Log.entryAdded" && p.entry.level === "error") {
      errors.push(`${p.entry.text}${p.entry.url ? ` (${p.entry.url})` : ""}`);
    } else if (msg.method === "Network.responseReceived" && p.type === "Document") {
      response = p.response;
    }
  });

  await call("Page.enable");
  await call("Runtime.enable");
  await call("Log.enable");
  await call("Network.enable");
  /* `mobile: false` de propósito: em emulação mobile o Chrome alarga a
     viewport até caber o conteúdo e a rolagem horizontal nunca reprova
     (a história completa está em scripts/a11y-admin-axe.mjs). */
  await call("Emulation.setDeviceMetricsOverride", {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1,
    mobile: false,
  });

  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await call("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    }
    return result.value;
  };

  const waitFor = async (expression, label, timeout = 15000) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (await evaluate(expression)) return;
      await sleep(50);
    }
    throw new Error(`esperei ${timeout / 1000}s por: ${label}`);
  };

  /** `until: "dom"` não espera o `load`, que espera pelas fontes. */
  const open = async (path, { until = "load" } = {}) => {
    const event = until === "dom" ? "Page.domContentEventFired" : "Page.loadEventFired";
    response = null;
    const loaded = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        stop();
        reject(new Error(`${path} não carregou em 30s`));
      }, 30000);
      const stop = cdp.on((msg) => {
        if (msg.sessionId !== sessionId || msg.method !== event) return;
        clearTimeout(timer);
        stop();
        resolve();
      });
    });
    /* Sem isto, um `navigate` que falha deixaria a espera rejeitar sozinha. */
    loaded.catch(() => {});
    const { errorText } = await call("Page.navigate", { url: `${BASE}${path}` });
    if (errorText) throw new Error(`${path}: ${errorText}`);
    await loaded;
    if (response?.status !== 200) throw new Error(`${path} respondeu ${response?.status ?? "nada"}`);
  };

  /** Centro do elemento na viewport. Elemento ausente ou sem área é erro. */
  const center = async (selector) => {
    const point = await evaluate(
      `(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return null;
        el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        const r = el.getBoundingClientRect();
        return r.width && r.height ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
      })()`,
    );
    if (!point) throw new Error(`nada para apontar em ${selector}`);
    return point;
  };

  /** Clique de mouse de verdade: se algo cobrir o elemento, quem recebe é o que cobre. */
  const click = async (selector) => {
    const { x, y } = await center(selector);
    const mouse = { x, y, button: "left", clickCount: 1 };
    await call("Input.dispatchMouseEvent", { type: "mousePressed", ...mouse });
    await call("Input.dispatchMouseEvent", { type: "mouseReleased", ...mouse });
  };

  /** Posição de quem rola: um seletor, ou o documento quando `within` é null. */
  const scrollState = (within) =>
    evaluate(
      `(() => {
        const el = ${within ? `document.querySelector(${JSON.stringify(within)})` : "document.scrollingElement"};
        return { top: Math.round(el.scrollTop), max: el.scrollHeight - el.clientHeight, view: el.clientHeight };
      })()`,
    );

  /** Espera a rolagem (que pode ser suave) parar de andar. */
  const settled = async (within) => {
    let last = await scrollState(within);
    for (let still = 0; still < 3; ) {
      await sleep(40);
      const now = await scrollState(within);
      still = now.top === last.top ? still + 1 : 0;
      last = now;
    }
    return last;
  };

  /**
   * Rola com a roda do mouse, meia tela por vez, até o topo, o fim ou um
   * deslocamento em px. `onStep` roda em cada parada, inclusive na primeira.
   */
  const scroll = async ({ within = null, to, onStep }) => {
    const at = within
      ? await evaluate(
          `(() => { const r = document.querySelector(${JSON.stringify(within)}).getBoundingClientRect();
             return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`,
        )
      : { x: WIDTH / 2, y: HEIGHT / 2 };
    let state = await settled(within);
    let idle = 0;
    await onStep?.(state);
    for (let i = 0; i < 400; i++) {
      const target = to === "top" ? 0 : to === "bottom" ? state.max : Math.min(to, state.max);
      const left = target - state.top;
      if (Math.abs(left) <= 1) break;
      const step = Math.min(Math.abs(left), Math.max(1, Math.floor(state.view / 2)));
      await call("Input.dispatchMouseEvent", {
        type: "mouseWheel",
        ...at,
        deltaX: 0,
        deltaY: Math.sign(left) * step,
      });
      const next = await settled(within);
      const moved = next.top !== state.top;
      state = next;
      /* Com a máquina ocupada, uma volta da roda pode render só depois da
         espera. Várias seguidas sem mover nada é que é o fim (ou a rolagem
         travada): quem chamou confere a posição. */
      idle = moved ? 0 : idle + 1;
      if (idle >= 5) break;
      await onStep?.(state);
    }
    return state;
  };

  /** O elemento aparece dentro da área visível de quem o contém? */
  const inView = (selector, within) =>
    evaluate(
      `(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const box = ${within ? `document.querySelector(${JSON.stringify(within)}).getBoundingClientRect()` : `{ top: 0, bottom: innerHeight }`};
        return r.bottom > box.top && r.top < box.bottom;
      })()`,
    );

  /** Roda em todo documento novo desta aba, antes de qualquer script da página. */
  const beforeLoad = (source) => call("Page.addScriptToEvaluateOnNewDocument", { source });

  /** Preferências do sistema: `{ scheme: "light", motion: "reduce" }`. */
  const prefer = ({ scheme = "dark", motion = "no-preference" }) =>
    call("Emulation.setEmulatedMedia", {
      features: [
        { name: "prefers-color-scheme", value: scheme },
        { name: "prefers-reduced-motion", value: motion },
      ],
    });

  const density = (deviceScaleFactor, size = {}) =>
    call("Emulation.setDeviceMetricsOverride", {
      width: WIDTH,
      height: HEIGHT,
      mobile: false,
      ...size,
      deviceScaleFactor,
    });

  /** Leva o ponteiro ao centro do elemento, ou a um ponto. */
  const hover = async (target) => {
    const { x, y } = typeof target === "string" ? await center(target) : target;
    await call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    return { x, y };
  };

  const mouse = (type, { x, y }) =>
    call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });

  /** Uma tecla de verdade: `press("Tab", { shift: true })`. */
  const press = async (key, { shift = false, ctrl = false, meta = false } = {}) => {
    const codes = {
      Tab: 9, Enter: 13, Escape: 27, " ": 32, PageDown: 34, End: 35, Home: 36,
      ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, k: 75,
    };
    const base = {
      key,
      code: key === " " ? "Space" : key.length === 1 ? `Key${key.toUpperCase()}` : key,
      windowsVirtualKeyCode: codes[key] ?? 0,
      modifiers: (ctrl ? 2 : 0) | (meta ? 4 : 0) | (shift ? 8 : 0),
    };
    const text = key === "Enter" ? "\r" : key === " " ? " " : undefined;
    await call("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", ...base, text });
    await call("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  };

  /** Escreve no elemento com foco, como quem digita. */
  const type = (text) => call("Input.insertText", { text });

  /** PNG ou WebP da viewport, de um recorte ou da página inteira. */
  const screenshot = async ({ format = "png", quality, clip, full = false } = {}) => {
    const { data } = await call("Page.captureScreenshot", {
      format,
      quality,
      captureBeyondViewport: full,
      clip: clip && { scale: 1, ...clip },
    });
    return Buffer.from(data, "base64");
  };

  /** Recarrega o documento, como F5. */
  const reload = async () => {
    response = null;
    const loaded = new Promise((resolve) => {
      const stop = cdp.on((msg) => {
        if (msg.sessionId !== sessionId || msg.method !== "Page.loadEventFired") return;
        stop();
        resolve();
      });
    });
    await call("Page.reload");
    await loaded;
    if (response?.status !== 200) throw new Error(`recarregar respondeu ${response?.status ?? "nada"}`);
  };

  /**
   * O botão voltar do navegador. Uma navegação do roteador é do mesmo
   * documento e não dispara `load`: quem chama espera o que precisa.
   */
  const back = async () => {
    const { currentIndex, entries } = await call("Page.getNavigationHistory");
    if (currentIndex < 1) throw new Error("não há para onde voltar");
    await call("Page.navigateToHistoryEntry", { entryId: entries[currentIndex - 1].id });
  };

  return {
    errors,
    open,
    evaluate,
    waitFor,
    click,
    scroll,
    scrollState,
    inView,
    beforeLoad,
    prefer,
    density,
    center,
    hover,
    mouse,
    press,
    type,
    screenshot,
    reload,
    back,
    call,
    /** Eventos CDP desta aba. Devolve o desligamento. */
    on: (method, handler) =>
      cdp.on((msg) => {
        if (msg.sessionId === sessionId && msg.method === method) handler(msg.params);
      }),
    async close() {
      off();
      await cdp.send("Target.disposeBrowserContext", { browserContextId });
    },
  };
}

/* ── execução ────────────────────────────────────────────────────────────── */

/** Não deu para medir: nunca se confunde com "mediu e passou". */
function unmeasured(message) {
  console.error(`não medido: ${message}`);
  process.exit(2);
}

const selected = CASES.filter((c) => !ONLY || c.name.includes(ONLY));
if (selected.length === 0) {
  unmeasured(`nenhum caso contém "${ONLY}" (existem: ${CASES.map((c) => c.name).join(", ")})`);
}
try {
  await fetch(BASE, { redirect: "manual" });
} catch {
  unmeasured(`${BASE} não responde; suba o site com "pnpm build && pnpm start"`);
}

const profile = mkdtempSync(join(tmpdir(), "e2e-site-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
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
chrome.on("error", (error) => {
  chrome.failure = error.message;
});

const results = [];
let cdp;
let broken = null;

/** Cada caso sai assim que termina: uma rodada inteira leva dezenas de minutos. */
function report(r) {
  const bad = r.checks.some((c) => !c.passed);
  console.log(`${bad ? "✗" : "✓"} ${r.name.padEnd(28)} ${r.checks.length} asserções · ${(r.ms / 1000).toFixed(1)}s`);
  for (const c of r.checks) {
    if (c.passed && !VERBOSE) continue;
    console.log(`    ${c.passed ? "✓" : "✗"} ${c.label}${c.detail && !c.passed ? ` (${c.detail})` : ""}`);
  }
}
if (!AS_JSON) console.log(`ponta a ponta em ${BASE} · viewport ${WIDTH}×${HEIGHT}\n`);

try {
  cdp = connect(await browserWebSocketUrl(chrome));
  await cdp.ready;

  for (const { name, run } of selected) {
    const t = createChecks();
    const startedAt = Date.now();
    const page = await createPage(cdp);
    try {
      await run(page, t);
    } catch (error) {
      t.ok(false, "o caso chegou ao fim", error.message);
    }
    await page.close();
    if (t.checks.length === 0) t.ok(false, "o caso confere alguma coisa");
    const result = { name, ms: Date.now() - startedAt, checks: t.checks };
    results.push(result);
    if (!AS_JSON) report(result);
  }
} catch (error) {
  broken = error;
} finally {
  cdp?.close();
  chrome.kill();
  // O Chrome ainda escreve no perfil por alguns ms depois do kill; a limpeza
  // é higiene, nunca motivo de falha.
  await sleep(300);
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    /* perfil temporário; o SO recolhe */
  }
}

if (broken) unmeasured(broken.message);

/* ── relatório ───────────────────────────────────────────────────────────── */

const failed = results.flatMap((r) => r.checks.filter((c) => !c.passed));

if (AS_JSON) {
  console.log(JSON.stringify(results, null, 2));
} else {
  const total = results.reduce((n, r) => n + r.checks.length, 0);
  console.log(`\n${results.length} caso(s) · ${total} asserções · ${failed.length} falha(s)`);
}
process.exit(failed.length > 0 ? 1 : 0);
