/**
 * Casos da garagem em scripts/e2e-site.mjs (change n1-redesign, grupos 5 e
 * 14): o código das demos fora da carga da home, abrir e fechar pelo teclado
 * e pelo clique, o visor ampliado (foco preso e devolvido, o texto digitado
 * que volta), 390 px sem transbordar, a passagem pela rolagem (a garagem
 * presa, os três apps um depois do outro, a linha de cada um, nos dois
 * sentidos, em 1440, 1440 × 700, 900 e 390 px), o toque que a encerra (e o
 * trecho preso que some com ele), a demo que não chega sem aviso, a carga no
 * meio da passagem, o link para todos os projetos, o movimento reduzido (de
 * saída e escolhido no meio da visita) e o axe da garagem em cada estado.
 *
 *   node scripts/e2e-site.mjs --only garagem:
 */
import { site } from "./e2e-chrome.mjs";
import { axeSource } from "./e2e-holo.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Os scripts de /_next/static/ que a página baixou até agora. */
const SCRIPTS = `[...new Set(performance.getEntriesByType("resource")
  .filter((r) => r.initiatorType === "script" || r.name.endsWith(".js"))
  .map((r) => new URL(r.name).pathname)
  .filter((p) => p.startsWith("/_next/static/")))]`;

/** Uma frase que só existe no código de cada demo (src/lib/n1/phone/). */
const MARKS = {
  "remote-harness": "Permission denied. Command skipped.",
  dermagenix: "Vamos rever a evolu",
  doctorx: "Nenhuma proposta enviada.",
};

const STAGE = `document.querySelector("#projects [data-phone-stage]")`;
const DEMO = `document.querySelector("#projects [data-demo-root], dialog[open] [data-demo-root]")`;
const ITEM = (n) => `#projects ul > li:nth-child(${n}) button`;
const EXPAND = `#projects [aria-haspopup="dialog"]`;
const FOCUS = `(document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent || "").trim()`;

async function toGarage(page) {
  await page.evaluate(`(() => {
    const top = document.getElementById("projects").getBoundingClientRect().top + scrollY;
    window.scrollTo({ top, behavior: "instant" });
  })()`);
  await sleep(700);
}

/** The app open, grown and the page scrolled to it: what a click needs to land. */
async function opened(page, app) {
  await page.waitFor(`${STAGE}.dataset.phoneStage === "app" && ${STAGE}.dataset.app === ${JSON.stringify(app)} && !!${DEMO}`, `abrir ${app}`, 8000);
  await sleep(900);
}

/** Quais demos têm código nestes scripts. */
async function demosIn(page, scripts) {
  const origin = await page.evaluate("location.origin");
  const found = new Set();
  for (const path of scripts) {
    const body = await (await fetch(new URL(path, origin))).text();
    for (const [app, mark] of Object.entries(MARKS)) if (body.includes(mark)) found.add(app);
  }
  return [...found].sort();
}

/* ── a carga ─────────────────────────────────────────────────────────────── */

async function noDemoOnLoad(page, t) {
  await site(page, "/en");
  await sleep(2500);
  t.equal(await demosIn(page, await page.evaluate(SCRIPTS)), [], "a home carrega sem o código de nenhuma demo");
  t.equal(await page.evaluate(`${STAGE}.dataset.phoneStage`), "home", "o telefone começa na tela inicial");
  t.equal(await page.evaluate(`${STAGE}.hasAttribute("data-app")`), false, "sem app aberto");
  await toGarage(page);
  await page.click(ITEM(3));
  await opened(page, "doctorx");
  t.ok((await demosIn(page, await page.evaluate(SCRIPTS))).includes("doctorx"), "a demo desce quando a garagem chega e o app abre");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── abrir e fechar ──────────────────────────────────────────────────────── */

async function openAndClose(page, t) {
  await site(page, "/pt-BR");
  await toGarage(page);
  await page.click(ITEM(1));
  await opened(page, "remote-harness");
  t.equal(await page.evaluate(`${DEMO}.querySelector("[lang]").lang`), "en", "o Remote Harness fala inglês na página em português");
  await page.click(`#projects [data-answer="allow"]`);
  await page.waitFor(`!!document.querySelector("#projects [data-result]")`, "o resultado do comando");
  t.equal(await page.evaluate(`document.querySelector("#projects [data-result]").textContent`), "✓ 6 tests passed · 42 ms", "aprovar roda os testes");
  t.ok(await page.evaluate(`${STAGE}.contains(document.activeElement)`), "o foco fica no telefone quando o botão some");
  await page.press("Escape");
  await page.waitFor(`${STAGE}.dataset.phoneStage === "home"`, "voltar à tela inicial");
  t.equal(await page.evaluate(FOCUS), "Remote Harness", "o foco volta ao ícone");
  t.ok(await page.evaluate(`${STAGE}.contains(document.activeElement)`), "o ícone do telefone");
  await page.press("Enter");
  await opened(page, "remote-harness");
  t.equal(await page.evaluate(`!!document.querySelector("#projects [data-result]")`), false, "reabrir recomeça a demo");
  t.ok(await page.evaluate(`document.activeElement.matches("[data-demo-root]")`), "aberto pelo teclado, o foco entra no app");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── a passagem pela rolagem (D32, D36, D37) ─────────────────────────────── */

/**
 * Onde fica a garagem presa: o topo do quadro fixado (`T`), quanto ele fica
 * preso (`L`) e a rolagem em que isso começa. `at(p)` é a rolagem a `p` do
 * trecho preso (0 no começo, 1 no fim).
 */
const PIN = `(() => {
  const s = document.getElementById("projects");
  const f = s.querySelector(".frame");
  const T = parseFloat(getComputedStyle(f).top);
  return {
    T,
    L: s.offsetHeight - f.offsetHeight,
    start: s.getBoundingClientRect().top + scrollY - T,
    sticky: getComputedStyle(f).position,
    offset: Math.round(f.getBoundingClientRect().top - s.getBoundingClientRect().top),
  };
})()`;

/** O que a garagem mostra: o app no telefone, o item apertado, o caso, a linha de cada app, o foco e o que foi dito. */
const PASS = `(() => {
  const s = document.getElementById("projects");
  const stage = s.querySelector("[data-phone-stage]");
  const fill = (meter) => {
    const t = getComputedStyle(meter, "::after").transform;
    return t === "none" ? 1 : Math.round(new DOMMatrixReadOnly(t).a * 100) / 100;
  };
  const head = document.querySelector("header.n1-island").getBoundingClientRect().bottom;
  const phone = stage.querySelector("[data-phone]").getBoundingClientRect();
  const list = s.querySelector("ul").getBoundingClientRect();
  return {
    y: Math.round(scrollY),
    frame: Math.round(s.querySelector(".frame").getBoundingClientRect().top),
    app: stage.dataset.app ?? null,
    pressed: [...s.querySelectorAll("ul > li button")].findIndex((b) => b.getAttribute("aria-pressed") === "true"),
    case: (() => {
      const panel = s.querySelector("aside > [data-shown]");
      if (!panel?.checkVisibility({ visibilityProperty: true })) return null;
      return panel.dataset.panel === "start" ? "start" : (panel.querySelector("h3")?.textContent ?? null);
    })(),
    height: s.offsetHeight,
    meters: [...s.querySelectorAll("ul > li > [data-pass-line]")].map((m) => (m.checkVisibility() ? fill(m) : null)),
    said: s.querySelector("[aria-live]").textContent,
    focus: document.activeElement === document.body,
    whole: { head: Math.round(head), list: Math.round(list.top), phone: Math.round(phone.bottom), view: innerHeight },
  };
})()`;

/** Os deslocamentos de layout sem toque, clique ou tecla recente, com o que se moveu. */
const WATCH_SHIFTS = `(() => {
  window.__garageShifts = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.hadRecentInput) continue;
      const moved = entry.sources.map((source) => source.node?.nodeName + "." + String(source.node?.className ?? "").slice(0, 24));
      window.__garageShifts.push(Math.round(entry.value * 10000) / 10000 + " " + moved.join(" "));
    }
  }).observe({ type: "layout-shift", buffered: true });
})();`;

const APPS = ["remote-harness", "dermagenix", "doctorx"];
const NAMES = ["Remote Harness", "Dermagenix", "DoctorX"];

/**
 * A rolagem a `p` do trecho preso, de uma vez, e o que a garagem mostra depois
 * que o app assenta (abrir pela rolagem fecha o anterior antes, 340 ms).
 */
async function passAt(page, p) {
  const pin = await page.evaluate(PIN);
  await page.evaluate(`window.scrollTo({ top: ${Math.round(pin.start + p * pin.L)}, behavior: "instant" })`);
  await sleep(1100);
  return page.evaluate(PASS);
}

/** O app e as linhas esperados em `p`: 12 svh na tela inicial, depois 80 svh por app (PASS_LEAD, PASS_STEP). */
function expected(p) {
  const lead = 12 / 252;
  const progress = Math.max(0, Math.min(1, (p - lead) / (1 - lead))) * 3;
  const step = progress > 0 ? Math.min(2, Math.floor(progress)) : null;
  return { app: step === null ? null : APPS[step], meters: [0, 1, 2].map((i) => Math.max(0, Math.min(1, progress - i))) };
}

const near = (a, b) => a.length === b.length && a.every((x, i) => x !== null && Math.abs(x - b[i]) <= 0.02);

/**
 * Descendo pela garagem, a rolagem abre o Remote Harness, o Dermagenix e o
 * DoctorX, com a lista, o caso e a linha de cada app; subindo, o caminho se
 * desfaz até a tela inicial, com o mesmo quadro em cada posição. Nada é dito,
 * o foco fica onde estava e a página não rola sozinha.
 */
async function byScroll(page, t, { width, height, mobile = false, density = 1 }) {
  const size = `${width}×${height}`;
  await page.density(density, { width, height, mobile });
  await site(page, "/en", { before: WATCH_SHIFTS });
  const pin = await page.evaluate(PIN);
  t.equal(pin.sticky, "sticky", `${size}: a garagem fica presa`);
  const loaded = (await page.evaluate("window.__garageShifts")).length;
  t.ok(pin.L > height * 2, `${size}: por mais de duas telas de rolagem`, String(pin.L));
  const tall = await page.evaluate(`document.getElementById("projects").offsetHeight`);
  const stops = [0.02, 0.2, 0.5, 0.8, 1];
  const seen = {};
  for (const p of [...stops, ...stops.slice(0, -1).reverse()]) {
    const now = await passAt(page, p);
    const want = expected(p);
    const label = `${size}, ${Math.round(p * 100)}% da passagem`;
    t.equal(now.frame, Math.round(pin.T), `${label}: o quadro fica parado`);
    t.equal(now.app, want.app, `${label}: o telefone mostra ${want.app ?? "a tela inicial"}`);
    const index = want.app ? APPS.indexOf(want.app) : -1;
    // O caso acompanha em toda largura; até 1030 px, abaixo do trecho preso, sem o convite da tela inicial.
    const shown = index >= 0 ? NAMES[index] : width <= 1030 ? null : "start";
    t.equal([now.pressed, now.case], [index, shown], `${label}: a lista e o caso acompanham`);
    t.equal(now.height, tall, `${label}: a seção mantém a altura, nada abaixo dela se move`);
    t.ok(near(now.meters, want.meters), `${label}: a linha de cada app`, JSON.stringify({ got: now.meters, want: want.meters }));
    t.equal([now.said, now.focus], ["", true], `${label}: nada dito, o foco parado`);
    const target = Math.round(pin.start + p * pin.L);
    t.ok(Math.abs(now.y - target) <= 1, `${label}: a página não rolou sozinha`, `${now.y} e ${target}`);
    const w = now.whole;
    t.ok(w.list >= w.head && w.phone <= w.view, `${label}: a lista e o telefone inteiros na tela`, JSON.stringify(w));
    const again = seen[p];
    if (again) t.equal({ ...now, y: 0 }, { ...again, y: 0 }, `${label}: subindo, o mesmo quadro que descendo`);
    seen[p] = now;
  }
  // Descendo e subindo, trocar o app, a lista e o caso não desloca nada que estava na tela.
  t.equal((await page.evaluate("window.__garageShifts")).slice(loaded), [], `${size}: a passagem não desloca o layout`);
  // A roda ou o dedo sobre o telefone, com um app aberto pela rolagem, rolam a página, não o app.
  await passAt(page, 0.5);
  const over = await page.evaluate(`(() => {
    const box = document.querySelector("#projects [data-phone]").getBoundingClientRect();
    return { x: Math.round(box.left + box.width / 2), py: Math.round(box.top + box.height * 0.6), y0: Math.round(scrollY) };
  })()`);
  if (mobile) {
    await page.call("Input.synthesizeScrollGesture", { x: over.x, y: over.py, yDistance: -240, gestureSourceType: "touch", speed: 1200 });
  } else {
    await page.call("Input.dispatchMouseEvent", { type: "mouseWheel", x: over.x, y: over.py, deltaX: 0, deltaY: 240 });
  }
  await sleep(700);
  const after = await page.evaluate(`({ y: Math.round(scrollY), app: Math.max(0, ...[...document.querySelectorAll("#projects [data-scroll]")].map((e) => e.scrollTop)) })`);
  t.ok(after.y - over.y0 > 100 && after.app === 0, `${size}: ${mobile ? "o dedo" : "a roda"} sobre o telefone rola a página, não o app`, JSON.stringify({ ...over, ...after }));
  const before = await passAt(page, -0.15);
  t.equal(before.app, null, `${size}: antes da passagem, a tela inicial`);
  t.equal(page.errors, [], "nenhum erro no console");
}

/**
 * O visitante toma o telefone no meio da passagem: o app que ele escolhe
 * fica, a rolagem não troca mais nada até a página recarregar, e a garagem
 * solta onde ele está. O foco que entra na lista também encerra a rolagem.
 */
/** O quadro acompanha a página a cada passo de `by` px, `steps` vezes: nenhum trecho preso sem nada mudar. */
async function followsPage(page, by, steps) {
  const moved = [];
  for (let i = 0; i < steps; i++) {
    const before = await page.evaluate(PASS);
    await page.evaluate(`window.scrollBy({ top: ${by}, behavior: "instant" })`);
    await sleep(150);
    const after = await page.evaluate(PASS);
    const scrolled = after.y - before.y;
    if (scrolled !== 0 && Math.abs(after.frame - (before.frame - scrolled)) > 1) moved.push(`${before.y}: ${before.frame} → ${after.frame}`);
  }
  return moved;
}

async function takeOver(page, t) {
  await site(page, "/en");
  const middle = await passAt(page, 0.5);
  t.equal(middle.app, "dermagenix", "no meio, a rolagem abriu o Dermagenix");
  const phoneTop = `document.querySelector("#projects [data-phone]").getBoundingClientRect().top`;
  const still = { frame: middle.frame, phone: await page.evaluate(phoneTop) };
  await page.click(ITEM(1));
  const moved = { frame: (await page.evaluate(PASS)).frame, phone: await page.evaluate(phoneTop) };
  t.ok(
    Math.abs(moved.frame - still.frame) <= 1 && Math.abs(moved.phone - still.phone) <= 1,
    "o toque não move nada na tela: o trecho preso sai, e a página volta o mesmo tanto",
    JSON.stringify({ still, moved }),
  );
  await opened(page, "remote-harness");
  const chosen = await page.evaluate(PASS);
  t.equal([chosen.pressed, chosen.case, chosen.said], [0, "Remote Harness", "Remote Harness demo"], "o toque abre o Remote Harness e o diz");
  t.ok(near(chosen.meters, [1, 0, 0]), "a linha do app escolhido cheia, as outras vazias", JSON.stringify(chosen.meters));
  const frame = chosen.frame;
  await page.evaluate(`window.scrollBy({ top: 300, behavior: "instant" })`);
  await sleep(1100);
  const later = await page.evaluate(PASS);
  t.equal(later.app, "remote-harness", "rolando depois do toque, o telefone fica no Remote Harness");
  t.ok(Math.abs(later.frame - (frame - 300)) <= 1, "e a garagem sai com a rolagem, sem o resto do trecho preso", `${frame} e ${later.frame}`);
  t.equal(await followsPage(page, -200, 6), [], "subindo, a garagem desce com a página desde o primeiro passo");
  await page.evaluate(`window.scrollBy({ top: -1200, behavior: "instant" })`);
  await sleep(1100);
  t.equal((await page.evaluate(PASS)).app, "remote-harness", "nem subindo a rolagem troca o app");
  // Acima da garagem e de volta, e abaixo dela e de volta: o quadro anda com a página o tempo todo.
  await page.evaluate(`(() => { const s = document.getElementById("projects"); window.scrollTo({ top: s.getBoundingClientRect().top + scrollY - innerHeight - 100, behavior: "instant" }); })()`);
  await sleep(300);
  t.equal(await followsPage(page, 200, 14), [], "voltando de cima, a garagem passa com a página, sem trecho preso");
  t.equal(await followsPage(page, -200, 14), [], "e voltando de baixo também");
  t.equal((await page.evaluate(PASS)).app, "remote-harness", "e o telefone fica no Remote Harness");

  await site(page, "/en");
  t.equal((await passAt(page, 0.2)).app, "remote-harness", "recarregada, a rolagem volta a abrir os apps");
  await page.evaluate(`document.querySelector(${JSON.stringify(ITEM(3))}).focus()`);
  const focused = await passAt(page, 0.8);
  t.equal(focused.app, "remote-harness", "o foco na lista encerra a rolagem: o telefone fica no Remote Harness");
  t.equal(focused.said, "", "e nada é dito, porque o visitante não abriu nada");
  t.equal(page.errors, [], "nenhum erro no console");
}

/**
 * Uma demo que não chega (o build mudou e os pedaços antigos sumiram): a
 * rolagem não abre nada, não avisa nem diz nada, e a lista e o caso ficam na
 * tela inicial, como o telefone. Só a abertura do visitante avisa.
 */
async function demoGone(page, t) {
  await site(page, "/en");
  const wide = await page.evaluate("innerWidth > 1030");
  // As demos só descem perto da garagem: daqui em diante, nenhum pedaço da página chega.
  await page.call("Network.setBlockedURLs", { urls: ["*/_next/static/chunks/*.js"] });
  const notice = `[...document.querySelectorAll('[role=status][aria-atomic=true] p')].map((p) => p.textContent).join(" ")`;
  const seen = [];
  for (const p of [0.3, 0.6, 0.85, 0.6, 0.3]) {
    const now = await passAt(page, p);
    seen.push({ p, app: now.app, pressed: now.pressed, case: now.case, said: now.said, notice: await page.evaluate(notice) });
  }
  t.equal(seen.map((s) => s.notice).filter(Boolean), [], "a rolagem não mostra aviso nenhum");
  t.equal(
    seen.filter((s) => s.app !== null || s.pressed !== -1 || s.case !== (wide ? "start" : null) || s.said !== ""),
    [],
    "o telefone, a lista e o caso ficam na tela inicial, e nada é dito",
  );
  await page.click(ITEM(2));
  await page.waitFor(`${JSON.stringify("")} !== ${notice}`, "o aviso da abertura do visitante", 8000);
  t.ok((await page.evaluate(notice)).length > 0, "a abertura do visitante avisa que a parte não carregou", await page.evaluate(notice));
  await page.call("Network.setBlockedURLs", { urls: [] });
}

/** O topo do quadro a cada quadro desde o começo do documento, com a rolagem e o `--pin`. */
const SAMPLE_FRAME = `window.__tops = [];
(function tick() {
  const f = document.querySelector("#projects .frame");
  if (f) window.__tops.push([Math.round(f.getBoundingClientRect().top), Math.round(scrollY), f.style.getPropertyValue("--pin")]);
  if (performance.now() < 9000) requestAnimationFrame(tick);
})();`;

/**
 * Recarregada no meio da passagem, com a CPU 6× mais lenta: antes de a página
 * responder, o quadro já fica preso perto de onde vai ficar (o `--pin` que o
 * CSS adivinha), não sob o topo para pular depois.
 */
async function reloadMidPass(page, t) {
  for (const [width, height, mobile] of [[390, 844, true], [900, 900, false]]) {
    await page.density(mobile ? 2 : 1, { width, height, mobile });
    await reloadedAt(page, t, width);
  }
}

async function reloadedAt(page, t, width) {
  await site(page, "/en", { before: SAMPLE_FRAME });
  await passAt(page, 0.5);
  await page.call("Emulation.setCPUThrottlingRate", { rate: 6 });
  await page.reload();
  await sleep(3500);
  await page.call("Emulation.setCPUThrottlingRate", { rate: 1 });
  const tops = await page.evaluate("window.__tops");
  const last = tops.at(-1);
  const restored = tops.filter(([, y]) => y === last[1]);
  const early = restored.filter(([, , pin]) => !pin);
  const worst = Math.max(0, ...restored.map(([top]) => Math.abs(top - last[0])));
  t.ok(early.length > 0, `${width} px: o quadro aparece antes de a página responder`, `${early.length} quadros`);
  t.ok(worst <= 30, `${width} px: e fica a até 30 px de onde a página o prende`, `${worst} px (preso a ${last[0]} px)`);
}

/**
 * O movimento reduzido escolhido no meio da passagem: o quadro parado de uma
 * carga com ele, a tela inicial e nada apertado; a rolagem não abre mais nada.
 */
async function reducedLater(page, t) {
  await site(page, "/en");
  const wide = await page.evaluate("innerWidth > 1030");
  t.equal((await passAt(page, 0.6)).app, "dermagenix", "a rolagem abriu o Dermagenix");
  await page.evaluate(`document.querySelector("footer button").click()`);
  await sleep(600);
  t.equal(await page.evaluate(`document.documentElement.getAttribute("data-motion")`), "reduce", "o rodapé reduz o movimento");
  const pass = `${STAGE}.dataset.pass`;
  for (const into of [0.2, 0.5, 0.9]) {
    await page.evaluate(`(() => {
      const s = document.getElementById("projects");
      window.scrollTo({ top: s.getBoundingClientRect().top + scrollY + s.offsetHeight * ${into} - innerHeight / 2, behavior: "instant" });
    })()`);
    await sleep(700);
    const now = await page.evaluate(PASS);
    t.equal(
      [now.app, now.pressed, now.case, await page.evaluate(pass)],
      [null, -1, wide ? "start" : null, "rest"],
      `a ${Math.round(into * 100)}% da seção, a tela inicial, nada apertado, e as áreas das demos rolam de novo`,
    );
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── todos os projetos (D35, D39) ────────────────────────────────────────── */

const ALL = (lang) => `#projects a[href="/${lang}/projects"]`;

async function allProjects(page, t) {
  await page.call("Emulation.setScriptExecutionDisabled", { value: true });
  await page.prefer({ scheme: "dark" });
  await page.open("/pt-BR");
  const bare = await page.evaluate(`(() => {
    const link = document.querySelector(${JSON.stringify(ALL("pt-BR"))});
    const list = document.querySelector("#projects ul");
    const talk = document.querySelector('#projects a[href="/pt-BR#talk"]');
    return link && { text: link.textContent, seen: link.checkVisibility(), order: !!(list.compareDocumentPosition(link) & 4) && !!(link.compareDocumentPosition(talk) & 4) };
  })()`);
  t.ok(bare && /^Ver todos os projetos \(\d+\)$/.test(bare.text) && bare.seen, "sem JavaScript, o link para todos os projetos aparece", JSON.stringify(bare));
  t.ok(bare?.order, "abaixo da lista e acima do Talk+");
  await page.call("Emulation.setScriptExecutionDisabled", { value: false });

  for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true]]) {
    await page.density(mobile ? 2 : 1, { width, height, mobile });
    await site(page, "/en");
    const text = await page.evaluate(`document.querySelector(${JSON.stringify(ALL("en"))})?.textContent ?? ""`);
    const count = Number(/^Show all projects \((\d+)\)$/.exec(text)?.[1]);
    t.ok(count > 0, `${width} px: "Show all projects (N)"`, text);
    // Pelo teclado: o link focado aparece na tela, mesmo abaixo do trecho preso (em uma coluna).
    await page.evaluate(`document.querySelector(${JSON.stringify(ALL("en"))}).focus()`);
    await sleep(700);
    const seen = await page.evaluate(`(() => {
      const box = document.querySelector(${JSON.stringify(ALL("en"))}).getBoundingClientRect();
      return { top: Math.round(box.top), bottom: Math.round(box.bottom), view: innerHeight };
    })()`);
    t.ok(seen.top >= 0 && seen.bottom <= seen.view, `${width} px: o link focado fica na tela`, JSON.stringify(seen));
    await page.click(ALL("en"));
    await page.waitFor(`location.pathname === "/en/projects"`, "chegar à lista de projetos", 8000);
    await page.waitFor(`/Portfolio · \\d+ projects/.test(document.querySelector("main")?.textContent ?? "")`, "a capa da lista", 8000);
    const listed = await page.evaluate(`Number(/Portfolio · (\\d+) projects/.exec(document.querySelector("main").textContent)[1])`);
    t.equal(count, listed, `${width} px: N é o número de projetos da lista`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o visor ampliado ────────────────────────────────────────────────────── */

async function expanded(page, t) {
  await site(page, "/en");
  await toGarage(page);
  await page.click(ITEM(1));
  await opened(page, "remote-harness");
  await page.click(`#projects input[aria-label="Search sessions"]`);
  await page.type("acme");
  const scrolled = await page.evaluate(`(() => {
    const list = ${DEMO}.querySelector("[data-scroll]");
    list.scrollTop = 90;
    return list.scrollTop;
  })()`);
  await sleep(100);
  await page.click(EXPAND);
  await page.waitFor(`!!document.querySelector("dialog[open] [data-demo-root]") && ${STAGE}.dataset.phoneStage === "expanded"`, "a janela abrir", 8000);
  await sleep(400);
  t.equal(
    await page.evaluate(`document.querySelector('dialog[open] input[aria-label="Search sessions"]').value`),
    "acme",
    "a demo passa à janela com o texto digitado",
  );
  t.ok(scrolled > 0, "a lista do telefone rolou", String(scrolled));
  // A janela é mais alta: a lista rola no máximo até onde cabe.
  const kept = await page.evaluate(`(() => {
    const list = document.querySelector("dialog[open] [data-scroll]");
    return { top: list.scrollTop, max: list.scrollHeight - list.clientHeight };
  })()`);
  t.equal(kept.top, Math.min(scrolled, kept.max), "e chega à janela rolada");
  let inside = true;
  for (let i = 0; i < 14; i++) {
    await page.press("Tab");
    inside &&= await page.evaluate(`!!document.activeElement.closest("dialog[open]")`);
  }
  await page.press("Tab", { shift: true });
  inside &&= await page.evaluate(`!!document.activeElement.closest("dialog[open]")`);
  t.ok(inside, "o foco fica preso na janela, nos dois sentidos");
  // O foco que passou pelas sessões também rola a lista: ela volta daqui.
  const last = await page.evaluate(`document.querySelector("dialog[open] [data-scroll]").scrollTop`);
  await page.press("Escape");
  await page.waitFor(`!document.querySelector("dialog[open]") && ${STAGE}.dataset.phoneStage === "app"`, "a janela fechar", 4000);
  t.ok(await page.evaluate(`${STAGE}.contains(${DEMO})`), "a demo volta ao telefone");
  t.equal(await page.evaluate(`${DEMO}.querySelector('input[aria-label="Search sessions"]').value`), "acme", "com o texto digitado");
  const back = await page.evaluate(`(() => {
    const list = ${DEMO}.querySelector("[data-scroll]");
    return { top: list.scrollTop, max: list.scrollHeight - list.clientHeight };
  })()`);
  t.equal(back.top, Math.min(last, back.max), "e a rolagem que tinha na janela");
  t.equal(await page.evaluate(FOCUS), "Expand", "o foco volta a Ampliar");
  t.equal(await page.evaluate(`document.documentElement.hasAttribute("data-n1-modal")`), false, "a página volta a rolar");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── 390 px ──────────────────────────────────────────────────────────────── */

async function narrow(page, t) {
  await page.density(2, { width: 390, height: 844, mobile: true });
  await site(page, "/pt-BR");
  await toGarage(page);
  await page.click(ITEM(2));
  await opened(page, "dermagenix");
  await sleep(900);
  t.ok(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "nada transborda em 390 px");
  const box = await page.evaluate(`(() => {
    const head = document.querySelector("header.n1-island").getBoundingClientRect().bottom;
    const phone = ${STAGE}.querySelector("[data-phone]").getBoundingClientRect();
    const tools = ${STAGE}.lastElementChild.getBoundingClientRect();
    return { head, top: phone.top, bottom: tools.bottom, height: innerHeight };
  })()`);
  t.ok(box.top >= box.head - 1 && box.bottom <= box.height + 1, "o telefone e os botões ficam inteiros na tela", JSON.stringify(box));
  t.equal(
    await page.evaluate(`(() => { const p = document.querySelector("#projects aside > [data-shown]"); return p.checkVisibility({ visibilityProperty: true }) && p.dataset.panel; })()`),
    "dermagenix",
    "o caso aparece abaixo, com um app aberto",
  );
  const tools = await page.evaluate(`[...${STAGE}.lastElementChild.querySelectorAll("button")].map((b) => Math.round(b.getBoundingClientRect().height))`);
  t.ok(tools.length === 2 && tools.every((h) => h >= 44), "Tela de início e Ampliar têm 44 px de alvo", JSON.stringify(tools));
  t.equal(page.errors, [], "nenhum erro no console");
}

/** O rótulo acima do título cabe numa linha em 320 px, nos dois idiomas, como no protótipo. */
async function kicker(page, t) {
  await page.density(2, { width: 320, height: 640, mobile: true });
  for (const lang of ["pt-BR", "en"]) {
    await site(page, `/${lang}`);
    const lines = await page.evaluate(`(() => {
      const kicker = document.querySelector("#projects .frame > p");
      return Math.round(kicker.getBoundingClientRect().height / parseFloat(getComputedStyle(kicker).lineHeight));
    })()`);
    t.equal(lines, 1, `o rótulo da garagem numa linha em 320 px (${lang})`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o visor ampliado num telefone ───────────────────────────────────────── */

/**
 * Os controles visíveis da janela com menos de 44 × 44 px, ou que outra coisa
 * cobre: o centro e o meio de cada lado (2 px para dentro) respondem a ele.
 * Só os que estão inteiros na tela e na lista que os rola são tocados.
 */
const SMALL = `(() => {
  const dialog = document.querySelector("dialog[open]");
  return [...dialog.querySelectorAll("a[href], button, input, select, textarea, summary")]
    .filter((el) => el.checkVisibility())
    .flatMap((el) => {
      const r = el.getBoundingClientRect();
      const name = (el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 30);
      if (r.width < 43.5 || r.height < 43.5) return [name + " " + Math.round(r.width) + "×" + Math.round(r.height)];
      const view = el.closest("[data-scroll]")?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight };
      if (r.top < Math.max(0, view.top) || r.bottom > Math.min(innerHeight, view.bottom)) return [];
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const points = [[x, y], [x, r.top + 2], [x, r.bottom - 2], [r.left + 2, y], [r.right - 2, y]];
      return points.some(([px, py]) => !el.contains(document.elementFromPoint(px, py))) ? [name + " coberto"] : [];
    });
})()`;

/** Um botão da janela pelo texto ou pelo nome, apertado como um toque o apertaria. */
const PRESS = (label) => `(() => {
  const button = [...document.querySelectorAll("dialog[open] button")].find(
    (b) => b.checkVisibility() && (b.getAttribute("aria-label") || b.textContent).trim().startsWith(${JSON.stringify(label)}),
  );
  button?.click();
  return !!button;
})()`;

async function expandedOnPhone(page, t) {
  await page.density(2, { width: 390, height: 844, mobile: true });
  await page.call("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await site(page, "/pt-BR");
  const apps = [
    [1, "remote-harness", ["Rate limit the login", "Sessions", "Settings"]],
    [2, "dermagenix", ["Revisar", "Trecho de origem", "Editar"]],
    [3, "doctorx", ["Visualizar", "Fazer proposta", "Voltar", "Voltar", "Filtrar", "Voltar", "Menu"]],
  ];
  for (const [n, app, screens] of apps) {
    await toGarage(page);
    await page.click(ITEM(n));
    await opened(page, app);
    await page.click(EXPAND);
    await page.waitFor(`!!document.querySelector("dialog[open] [data-demo-root]")`, "a janela abrir", 8000);
    await sleep(500);
    const box = await page.evaluate(`(({ x, y, width, height }) => [x, y, width, height])(document.querySelector("dialog[open]").getBoundingClientRect())`);
    t.equal(box, [0, 0, 390, 844], `${app}: a janela ocupa a tela`);
    t.equal(await page.evaluate(SMALL), [], `${app}: todo controle da janela tem 44 × 44 px, descoberto`);
    for (const label of screens) {
      t.ok(await page.evaluate(PRESS(label)), `${app}: ${label}`);
      await sleep(450);
      t.equal(await page.evaluate(SMALL), [], `${app}, depois de ${label}: 44 × 44 px, descoberto`);
    }
    await page.press("Escape");
    await page.waitFor(`!document.querySelector("dialog[open]")`, "a janela fechar", 4000);
    await sleep(300);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/**
 * Safari e Firefox no macOS não põem o foco num botão clicado: com o foco no
 * campo da demo, "Ampliar" apertado sem foco ainda devolve o foco a ele.
 */
async function focusBack(page, t) {
  await site(page, "/pt-BR");
  await toGarage(page);
  await page.click(ITEM(3));
  await opened(page, "doctorx");
  await page.evaluate(`[...document.querySelectorAll("#projects [data-demo-root] button")].find((b) => b.textContent.trim() === "Chats").click()`);
  await sleep(450);
  await page.evaluate(`[...document.querySelectorAll("#projects [data-demo-root] button")].find((b) => b.textContent.trim().startsWith("Marina")).click()`);
  await sleep(450);
  await page.evaluate(`document.querySelector('#projects [data-demo-root] input[name="message"]').focus()`);
  t.ok(await page.evaluate(`document.activeElement.matches('input[name="message"]')`), "o foco no campo da conversa");
  await page.evaluate(`document.querySelector(${JSON.stringify(EXPAND)}).click()`);
  await page.waitFor(`!!document.querySelector("dialog[open] [data-demo-root]")`, "a janela abrir", 8000);
  await sleep(400);
  await page.press("Escape");
  await page.waitFor(`!document.querySelector("dialog[open]") && ${STAGE}.dataset.phoneStage === "app"`, "a janela fechar", 4000);
  await sleep(200);
  const focus = await page.evaluate(`document.activeElement === document.querySelector(${JSON.stringify(EXPAND)}) || document.activeElement.tagName`);
  t.equal(focus, true, "o foco volta a Ampliar");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── movimento reduzido ──────────────────────────────────────────────────── */

async function reduced(page, t) {
  await site(page, "/en", { motion: "reduce" });
  await page.evaluate(`window.scrollTo({ top: document.getElementById("projects").getBoundingClientRect().top + scrollY - innerHeight * 0.6, behavior: "instant" })`);
  await sleep(600);
  t.equal(await page.evaluate(`${STAGE}.querySelector("[data-phone]").style.transform`), "", "o telefone não gira com a rolagem");
  const pin = await page.evaluate(PIN);
  t.equal([pin.sticky, pin.L, pin.offset], ["relative", 0, 0], "a garagem não fica presa, sem trecho a percorrer, no lugar");
  for (const into of [0.2, 0.5, 0.9]) {
    await page.evaluate(`(() => {
      const s = document.getElementById("projects");
      window.scrollTo({ top: s.getBoundingClientRect().top + scrollY + s.offsetHeight * ${into} - innerHeight / 2, behavior: "instant" });
    })()`);
    await sleep(700);
    const now = await page.evaluate(PASS);
    t.equal([now.app, now.meters.filter((m) => m !== null)], [null, []], `a ${Math.round(into * 100)}% da seção, nenhum app aberto e nenhuma linha`);
  }
  await toGarage(page);
  await page.click(ITEM(1));
  await opened(page, "remote-harness");
  const screen = await page.evaluate(`(() => {
    const el = ${STAGE}.querySelector("[data-open]");
    return { opacity: getComputedStyle(el).opacity, transform: getComputedStyle(el).transform };
  })()`);
  t.equal(screen, { opacity: "1", transform: "none" }, "o app abre sem crescer");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── axe ─────────────────────────────────────────────────────────────────── */

/** axe só na garagem (e na janela dela), como `axe` de e2e-chrome.mjs faz na página. */
async function audit(page, t, label, context = `document.getElementById("projects")`) {
  await page.evaluate(`${axeSource()}; 0`);
  const violations = await page.evaluate(`axe.run(${context}, { rules: { "target-size": { enabled: true } } }).then((r) =>
    r.violations.map((v) => v.id + ": " + v.nodes.map((n) => n.target.join(" ")).slice(0, 4).join(" | ")))`);
  t.equal(violations, [], `axe, ${label}: nenhuma violação`);
}

async function accessible(page, t) {
  await site(page, "/en", { motion: "reduce" });
  await toGarage(page);
  await audit(page, t, "tela inicial");
  for (const [n, app] of [[1, "remote-harness"], [2, "dermagenix"], [3, "doctorx"]]) {
    await page.click(ITEM(n));
    await opened(page, app);
    await audit(page, t, app);
  }
  await page.click(EXPAND);
  await page.waitFor(`!!document.querySelector("dialog[open] [data-demo-root]")`, "a janela abrir", 8000);
  await sleep(300);
  await audit(page, t, "janela do DoctorX", `document.querySelector("dialog[open]")`);
  t.equal(page.errors, [], "nenhum erro no console");
}

export function garageCases() {
  return [
    { name: "garagem:pela rolagem", run: (page, t) => byScroll(page, t, { width: 1440, height: 900 }) },
    { name: "garagem:pela rolagem em 1440 × 700", run: (page, t) => byScroll(page, t, { width: 1440, height: 700 }) },
    { name: "garagem:pela rolagem em 900 px", run: (page, t) => byScroll(page, t, { width: 900, height: 900 }) },
    { name: "garagem:pela rolagem em 390 px", run: (page, t) => byScroll(page, t, { width: 390, height: 844, mobile: true, density: 2 }) },
    { name: "garagem:o toque encerra a rolagem", run: takeOver },
    { name: "garagem:demo que não chega", run: demoGone },
    { name: "garagem:carga no meio da passagem", run: reloadMidPass },
    { name: "garagem:movimento reduzido no meio da visita", run: reducedLater },
    { name: "garagem:todos os projetos", run: allProjects },
    { name: "garagem:nenhuma demo na carga", run: noDemoOnLoad },
    { name: "garagem:abrir e fechar", run: openAndClose },
    { name: "garagem:visor ampliado", run: expanded },
    { name: "garagem:390 px", run: narrow },
    { name: "garagem:rótulo em 320 px", run: kicker },
    { name: "garagem:visor ampliado em 390 px", run: expandedOnPhone },
    { name: "garagem:foco devolvido sem foco no clique", run: focusBack },
    { name: "garagem:movimento reduzido", run: reduced },
    { name: "garagem:axe", run: accessible },
  ];
}
