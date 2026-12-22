/**
 * Casos do fim da home do N1 em scripts/e2e-site.mjs (n1-redesign, grupo 8):
 * Trajetória (#career), o piloto (#about), o hangar (#contact) e a janela
 * Resumo. Os filtros e a lista pelo teclado, o movimento reduzido (linha
 * cheia, título parado, foto aberta sem capacete, nada preso, hangar sem
 * escala), o capacete parado até o retrato estar inteiro na tela e tirado
 * pela rolagem com ele inteiro, nos dois sentidos (D34, D38), as
 * janelas (foco preso e devolvido, um link fecha), os alvos de toque de
 * 44 px em 390 (seções e janelas) e a página sem JavaScript
 * (todo grupo com seu nome, o e-mail à vista, nenhum controle que não
 * responderia).
 */
import { readFileSync } from "node:fs";
import { site } from "./e2e-chrome.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pt = JSON.parse(readFileSync(new URL("../src/dictionaries/pt-BR.json", import.meta.url), "utf8")).site.n1;

const $ = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
const shown = (selector) =>
  `[...document.querySelectorAll(${JSON.stringify(selector)})].filter((el) => el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().height > 0).length`;
const focused = `(() => { const el = document.activeElement; return el.tagName + ": " + (el.getAttribute("aria-label") || el.textContent.trim()).slice(0, 40) })()`;
const OPEN = `[...document.querySelectorAll("dialog")].find((d) => d.open)`;
/** Quantos elementos dentro de `scope` ficam presos na rolagem. */
const STICKY = (scope) =>
  `[...document.querySelectorAll(${JSON.stringify(`${scope} *`)})].filter((el) => getComputedStyle(el).position === "sticky").length`;
const chip = (label) =>`[...document.querySelectorAll("#career [role=group] button")].find((b) => b.textContent.startsWith(${JSON.stringify(label)}))`;

/** Rola até a seção e espera o motor desenhar. */
async function reach(page, id, offset = 0) {
  await page.evaluate(`(() => { const s = document.getElementById(${JSON.stringify(id)});
    window.scrollTo({ top: s.getBoundingClientRect().top + scrollY + ${offset}, behavior: "instant" }); })()`);
  await sleep(500);
}

/* ── Trajetória pelo teclado ────────────────────────────────────────────── */

async function filters(page, t) {
  await site(page, "/pt-BR");
  await reach(page, "career");
  t.equal(
    await page.evaluate(`[...document.querySelectorAll("#career [role=group] button")].map((b) => b.getAttribute("aria-pressed"))`),
    ["true", "false", "false"],
    "Carreira começa escolhida",
  );
  t.equal(await page.evaluate(shown("#career [data-current] ol > li")), 3, "três itens à vista");
  t.equal(await page.evaluate(`${$("#career [data-current] details")}.open`), true, "o primeiro aberto");

  await page.evaluate(`${chip(pt.career.groups.consulting)}.focus()`);
  await page.press("Enter");
  await sleep(150);
  t.equal(await page.evaluate(`${$("#career [data-current]")}.dataset.list`), "consulting", "Enter escolhe Consultoria");
  t.ok(
    (await page.evaluate(`${$("#career [role=status]")}.textContent`)).startsWith(`${pt.career.groups.consulting}:`),
    "e a troca é dita",
  );
  const toggle = `${$("#career button[aria-controls]")}`;
  await page.evaluate(`${toggle}.focus()`);
  await page.press(" ");
  await sleep(150);
  t.equal(await page.evaluate(`${toggle}.getAttribute("aria-expanded")`), "true", "Espaço mostra todos");
  t.ok((await page.evaluate(shown("#career [data-current] ol > li"))) > 3, "e a lista cresce");
  await page.press(" ");
  await sleep(600);
  t.equal(await page.evaluate(shown("#career [data-current] ol > li")), 3, "e volta a três");
  t.ok(
    await page.evaluate(`Math.abs(document.getElementById("career").getBoundingClientRect().top) < innerHeight`),
    "com o começo de Trajetória na tela",
  );
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── movimento reduzido ─────────────────────────────────────────────────── */

async function reduced(page, t) {
  await site(page, "/pt-BR", { motion: "reduce" });
  await reach(page, "career", 400);
  t.equal(await page.evaluate(`getComputedStyle(${$("#career [class*=head]")}).position`), "static", "o título não gruda");
  t.equal(await page.evaluate(`${$("#career [class*=line]")}.style.transform || "cheia"`), "scaleY(1)", "a linha está cheia");
  await reach(page, "about", -300);
  t.equal(await page.evaluate(`document.querySelectorAll("#about img").length`), 1, "a foto, sem capacete");
  t.equal(await page.evaluate(`${$("#about [class*=window]")}.style.transform`), "", "aberta inteira");
  t.equal(await page.evaluate(STICKY("#about")), 0, "e nada de Sobre mim fica preso");
  await reach(page, "contact", -400);
  t.equal(await page.evaluate(`${$("#contact [class*=art]")}.style.transform`), "", "o hangar sem escala");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o capacete até o retrato inteiro (D34, D38) ────────────────────────── */

/**
 * O retrato a cada posição: onde está (inteiro abaixo do topo e acima do fim
 * da tela?), o capacete (opacidade e transform) e a janela da foto. O
 * capacete em repouso é o `portraitFrame(0)`.
 */
const PILOT = `(() => {
  const section = document.getElementById("about");
  const portrait = section.querySelector("[class*=portrait]").getBoundingClientRect();
  const hat = section.querySelector("[class*=helmet]");
  const head = document.querySelector("header").getBoundingClientRect().bottom;
  return {
    section: Math.round(section.getBoundingClientRect().top),
    top: Math.round(portrait.top), bottom: Math.round(portrait.bottom),
    whole: portrait.top >= head - 1 && portrait.bottom <= innerHeight + 1,
    opacity: hat ? Number(hat.style.opacity) : null,
    transform: hat?.style.transform ?? null,
    photo: section.querySelector("[class*=window]").style.transform,
  };
})()`;
const AT_REST = "translateY(0%) rotate(0deg) scale(1)";

/** Põe o topo de Sobre mim em `top` da tela, sem rolagem suave, e espera o motor desenhar. */
async function pilotAt(page, top) {
  await page.evaluate(`(() => { const s = document.getElementById("about");
    window.scrollTo({ top: s.getBoundingClientRect().top + scrollY - ${top}, behavior: "instant" }); })()`);
  await page.evaluate("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
  await sleep(40);
  return page.evaluate(PILOT);
}

async function helmet(page, t, { width, height, mobile = false }) {
  const screen = `${width}×${height}`;
  await page.density(mobile ? 2 : 1, { width, height, mobile });
  await site(page, "/pt-BR");
  await reach(page, "about", -height);
  await page.waitFor(`!!document.querySelector("#about [class*=helmet] img")`, "o capacete chegar", 8000);
  const { sectionHeight, vh } = await page.evaluate(`({ sectionHeight: document.getElementById("about").offsetHeight, vh: innerHeight })`);

  /* Descendo, de quando a seção entra até ela sair por cima, de 16 em 16 px. */
  const tops = [];
  for (let top = vh; top > -sectionHeight; top -= 16) tops.push(top);
  const down = [];
  for (const top of tops) down.push(await pilotAt(page, top));

  const resting = (s) => s.opacity === 1 && s.transform === AT_REST;
  const started = down.findIndex((s) => !resting(s));
  const gone = down.findIndex((s) => s.opacity === 0);
  t.ok(started > 0, `${screen}: o capacete começa parado sobre a foto`, `parado até a seção a ${down[Math.max(0, started - 1)]?.section} px`);
  t.ok(
    down.slice(0, started).every((s) => s.photo === "scale(0.02)"),
    `${screen}: com a foto fechada enquanto o capacete está parado`,
  );
  t.ok(
    down.slice(0, started).some((s) => !s.whole),
    `${screen}: parado também enquanto o retrato ainda não está inteiro na tela`,
  );
  const moving = down.slice(started, gone + 1);
  t.ok(gone > started, `${screen}: e a rolagem o tira até sumir`);
  t.equal(
    moving.filter((s) => !s.whole).map((s) => `${s.section}: ${s.top}–${s.bottom}`),
    [],
    `${screen}: o retrato inteiro na tela do primeiro movimento do capacete até ele sumir`,
  );
  /* O capacete some a 80% do caminho, que leva de 0,45 a 0,7 tela. */
  const removal = started > 0 && gone > started ? down[started - 1].section - down[gone].section : 0;
  t.ok(removal >= vh * 0.3, `${screen}: a retirada dura um bom trecho de rolagem`, `${removal} px (${(removal / vh).toFixed(2)} tela)`);
  t.ok(
    down.slice(gone).every((s) => s.opacity === 0),
    `${screen}: e não volta enquanto a página desce`,
  );
  t.equal(down.at(-1).photo, "", `${screen}: com a foto inteira quando a seção sai`);

  /* Subindo pelas mesmas posições: o mesmo quadro, e o capacete volta pelo mesmo caminho. */
  const differ = [];
  for (let i = tops.length - 1; i >= 0; i--) {
    const up = await pilotAt(page, tops[i]);
    const was = down[i];
    if (Math.abs((up.opacity ?? 0) - (was.opacity ?? 0)) > 0.002 || up.transform !== was.transform || up.photo !== was.photo) {
      differ.push(`${tops[i]}: ${was.opacity} ${was.transform} / ${up.opacity} ${up.transform}`);
    }
  }
  t.equal(differ, [], `${screen}: subindo, cada posição desenha o mesmo quadro`);
  t.ok(resting(await pilotAt(page, vh)), `${screen}: e o capacete volta inteiro sobre a foto`);
  t.equal(page.errors, [], "nenhum erro no console");
}

/** O capacete e a janela da foto a cada quadro, desde o começo do documento. */
const SAMPLE_PILOT = `window.__pilot = [];
(function tick() {
  const s = document.getElementById("about");
  const hat = s?.querySelector("[class*=helmet]");
  const round = s?.querySelector("[class*=window]");
  if (round) window.__pilot.push([Math.round(performance.now()), hat ? Number(getComputedStyle(hat).opacity) : null, round.style.transform]);
  if (performance.now() < 9000) requestAnimationFrame(tick);
})();`;

/**
 * Quem chega a Sobre mim por um link (#about) ou recarrega ali já vê a foto
 * inteira: o capacete não aparece de repente sobre ela, nem a foto vira um
 * ponto. Saindo da tela, o capacete volta a ser posto, sem ser visto, e
 * descendo de novo tudo é como antes.
 */
async function arriveAtAbout(page, t) {
  await page.call("Emulation.setCPUThrottlingRate", { rate: 4 });
  await site(page, "/pt-BR#about", { before: SAMPLE_PILOT });
  await page.waitFor(`!!document.querySelector("#about [class*=helmet] img")`, "o capacete chegar", 8000);
  await sleep(1500);
  await page.call("Emulation.setCPUThrottlingRate", { rate: 1 });
  const samples = await page.evaluate("window.__pilot");
  const here = await page.evaluate(PILOT);
  t.ok(here.top < (await page.evaluate("innerHeight")) && here.bottom > 0, "aberta em #about, o retrato está na tela", JSON.stringify(here));
  t.equal(
    samples.filter(([, opacity, photo]) => (opacity ?? 0) > 0 || photo !== "").map((s) => s.join(" ")).slice(0, 4),
    [],
    "o capacete não aparece sobre a foto inteira, nem a foto fecha, em nenhum quadro",
  );
  await page.reload();
  await page.waitFor(`!!document.querySelector("#about [class*=helmet] img")`, "o capacete chegar de novo", 8000);
  await sleep(1200);
  const again = await page.evaluate("window.__pilot");
  t.equal(
    again.filter(([, opacity, photo]) => (opacity ?? 0) > 0 || photo !== "").map((s) => s.join(" ")).slice(0, 4),
    [],
    "recarregada em Sobre mim, o mesmo",
  );
  /* Para fora da tela, por baixo, e de volta: o capacete parado sobre a foto, como para quem desce. */
  const { vh } = await page.evaluate(`({ vh: innerHeight })`);
  await pilotAt(page, vh + 200);
  const back = await pilotAt(page, vh - 40);
  t.equal([back.opacity, back.transform, back.photo], [1, AT_REST, "scale(0.02)"], "voltando, o capacete está sobre a foto, parado");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── as janelas ─────────────────────────────────────────────────────────── */

async function windows(page, t) {
  await site(page, "/pt-BR");
  await reach(page, "about", 200);
  const playlist = `[...document.querySelectorAll("#about button")].find((b) => b.textContent.includes("Playlist"))`;
  await page.evaluate(`${playlist}.focus()`);
  await page.press("Enter");
  await page.waitFor(`!!${OPEN}`, "a Playlist abrir", 8000);
  t.ok(await page.evaluate(`${OPEN}.contains(document.activeElement)`), "o foco entra na Playlist", await page.evaluate(focused));
  for (let i = 0; i < 12; i++) await page.press("Tab");
  t.ok(await page.evaluate(`${OPEN}.contains(document.activeElement)`), "e Tab não sai dela");
  await page.press("Escape");
  await page.waitFor(`!${OPEN}`, "a Playlist fechar", 3000);
  t.ok(await page.evaluate(`document.activeElement === ${playlist}`), "Esc fecha e devolve o foco", await page.evaluate(focused));

  await reach(page, "contact");
  const write = `[...document.querySelectorAll("#contact button")].find((b) => b.textContent.includes(${JSON.stringify(pt.contact.write)}))`;
  await page.evaluate(`${write}.focus()`);
  await page.press("Enter");
  await page.waitFor(`!!${OPEN}?.querySelector("form")`, "a mensagem abrir", 8000);
  await page.evaluate(`${OPEN}.querySelector("button[type=submit]").click()`);
  /* Vazio, o servidor recusa: o primeiro campo leva o foco. */
  await page.waitFor(`document.activeElement?.name === "name"`, "o foco no primeiro campo recusado", 8000);
  t.ok(true, "o envio vazio aponta o nome");
  await page.press("Escape");
  await page.waitFor(`!${OPEN}`, "a mensagem fechar", 3000);

  await page.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })");
  await page.evaluate(`${$("header button[aria-haspopup=dialog]")}.click()`);
  await page.waitFor(`!!${OPEN}?.querySelector("dl")`, "o Resumo abrir", 8000);
  t.ok(await page.evaluate(`${OPEN}.contains(document.activeElement)`), "o foco entra no Resumo", await page.evaluate(focused));
  await page.click("dialog[open] dt a");
  await page.waitFor(`!${OPEN}`, "um link fechar o Resumo", 3000);
  const arrived = await page
    .waitFor(`Math.abs(document.getElementById("career").getBoundingClientRect().top) < 120`, "chegar a Trajetória", 6000)
    .then(() => true, () => false);
  const top = await page.evaluate(`Math.round(document.getElementById("career").getBoundingClientRect().top)`);
  t.ok(arrived, "e Liderança leva a Trajetória", `${top} px`);
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── alvos de toque em 390 ──────────────────────────────────────────────── */

/**
 * Os controles visíveis dentro de `scope`, cada um com o alvo que o dedo
 * acerta: a caixa do elemento somada à do seu `::before` absoluto, quando ele
 * a estende (os filtros, o link de cada linha, o e-mail). Devolve os menores
 * que 44 px e os que invadem outro.
 */
const targets = (scope) => `(() => {
  const boxes = [];
  for (const el of document.querySelectorAll(${JSON.stringify(scope)})) {
    if (!el.checkVisibility({ visibilityProperty: true }) || !el.getBoundingClientRect().width) continue;
    if (el.closest(".sr-only, [aria-hidden=true]")) continue;
    const r = el.getBoundingClientRect();
    const before = getComputedStyle(el, "::before");
    const grown = before.content !== "none" && before.position === "absolute";
    const top = grown ? Math.min(0, parseFloat(before.top) || 0) : 0, left = grown ? Math.min(0, parseFloat(before.left) || 0) : 0;
    const w = Math.max(r.width, grown ? parseFloat(before.width) || 0 : 0), h = Math.max(r.height, grown ? parseFloat(before.height) || 0 : 0);
    const name = (el.getAttribute("aria-label") || el.getAttribute("name") || el.textContent).replace(/\\s+/g, " ").trim().slice(0, 40);
    boxes.push({ name, x: r.left + left, y: r.top + top, w, h });
  }
  const meeting = [];
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
    const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (dx > 1 && dy > 1) meeting.push(a.name + " / " + b.name);
  }));
  return {
    count: boxes.length,
    small: boxes.filter((b) => b.w < 44 || b.h < 44).map((b) => b.name + " " + Math.round(b.w) + "x" + Math.round(b.h)),
    meeting,
  };
})()`;

async function touchTargets(page, t) {
  await page.call("Emulation.setTouchEmulationEnabled", { enabled: true });
  await page.call("Emulation.setEmitTouchEventsForMouse", { enabled: false });
  await page.density(1, { width: 390, height: 844, mobile: true });
  await site(page, "/pt-BR");
  t.equal(await page.evaluate("innerWidth"), 390, "a tela tem 390 px");
  t.ok(await page.evaluate(`matchMedia("(pointer: coarse)").matches`), "a emulação é de toque");

  const CONTROLS = ":is(a[href], button, summary, input, textarea)";
  for (const id of ["career", "about", "contact"]) {
    await reach(page, id);
    const { count, small, meeting } = await page.evaluate(targets(`#${id} ${CONTROLS}`));
    t.ok(count > 0, `#${id}: há controles`, String(count));
    t.equal(small, [], `#${id}: todo alvo tem 44 px`);
    t.equal(meeting, [], `#${id}: nenhum alvo invade outro`);
  }

  /* As janelas das seções: a mensagem e a Playlist. */
  const write = `[...document.querySelectorAll("#contact button")].find((b) => b.textContent.includes(${JSON.stringify(pt.contact.write)}))`;
  await page.evaluate(`${write}.click()`);
  await page.waitFor(`!!${OPEN}?.querySelector("form")`, "a mensagem abrir", 8000);
  await sleep(400);
  let measured = await page.evaluate(targets(`dialog[open] ${CONTROLS}`));
  t.equal(measured.small, [], "na mensagem, todo alvo tem 44 px");
  t.equal(measured.meeting, [], "e nenhum invade outro");
  await page.press("Escape");
  await page.waitFor(`!${OPEN}`, "a mensagem fechar", 3000);

  await reach(page, "about", 200);
  const playlist = `[...document.querySelectorAll("#about button")].find((b) => b.textContent.includes("Playlist"))`;
  await page.evaluate(`${playlist}.click()`);
  await page.waitFor(`!!${OPEN}?.querySelector("form")`, "a Playlist abrir", 8000);
  await sleep(400);
  measured = await page.evaluate(targets(`dialog[open] ${CONTROLS}`));
  t.equal(measured.small, [], "na Playlist, todo alvo tem 44 px");
  t.equal(measured.meeting, [], "e nenhum invade outro");
  await page.press("Escape");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── sem JavaScript ─────────────────────────────────────────────────────── */

async function withoutScript(page, t) {
  await page.call("Emulation.setScriptExecutionDisabled", { value: true });
  await page.open("/pt-BR");
  t.equal(
    await page.evaluate(`[...document.querySelectorAll("#career [data-list]")].map((g) => g.querySelector("h3").checkVisibility() && g.querySelector("h3").textContent)`),
    [pt.career.groups.career, pt.career.groups.consulting, pt.career.groups.own],
    "cada grupo à vista, com seu nome",
  );
  t.equal(
    await page.evaluate(shown("#career ol > li")),
    await page.evaluate(`document.querySelectorAll("#career ol > li").length`),
    "e todo item de cada um",
  );
  t.equal(await page.evaluate(shown("#career [role=group]")), 0, "sem filtros");
  t.equal(await page.evaluate(shown("#career button[aria-controls]")), 0, "sem ver todas");
  t.equal(await page.evaluate(shown("#about button, #contact button")), 0, "sem Playlist, copiar nem escrever");
  t.equal(
    await page.evaluate(`[document.querySelectorAll("#about img").length, ${$("#about [class*=window]")}.style.transform, ${STICKY("#about")}]`),
    [1, "", 0],
    "a foto inteira, sem capacete, e nada de Sobre mim preso",
  );
  t.equal(await page.evaluate(shown(`#contact a[href^="mailto:"]`)), 1, "o e-mail à vista");
  /* Abaixo de 1031 px o item do topo dá lugar ao menu, mas continua no HTML. */
  t.equal(
    await page.evaluate(`document.querySelectorAll("header a[href='/pt-BR/summary']").length > 0`),
    true,
    "o Resumo do topo é o link do resumo em 1 minuto",
  );
  await page.call("Emulation.setScriptExecutionDisabled", { value: false });
}

export function n1CareerCases() {
  return [
    { name: "n1-career:filtros pelo teclado", run: filters },
    { name: "n1-career:movimento reduzido", run: reduced },
    { name: "n1-career:capacete 1440", run: (page, t) => helmet(page, t, { width: 1440, height: 900 }) },
    { name: "n1-career:capacete 1440 × 700", run: (page, t) => helmet(page, t, { width: 1440, height: 700 }) },
    { name: "n1-career:capacete 900", run: (page, t) => helmet(page, t, { width: 900, height: 900 }) },
    { name: "n1-career:capacete 390", run: (page, t) => helmet(page, t, { width: 390, height: 844, mobile: true }) },
    { name: "n1-career:capacete ao chegar em #about", run: arriveAtAbout },
    { name: "n1-career:janelas", run: windows },
    { name: "n1-career:alvos de toque em 390", run: touchTargets },
    { name: "n1-career:sem JavaScript", run: withoutScript },
  ];
}
