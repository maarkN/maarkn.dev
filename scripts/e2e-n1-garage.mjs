/**
 * Casos da garagem em scripts/e2e-site.mjs (change n1-redesign, grupo 5): o
 * código das demos fora da carga da home, abrir e fechar pelo teclado e pelo
 * clique, o visor ampliado (foco preso e devolvido, o texto digitado que
 * volta), 390 px sem transbordar, o movimento reduzido e o axe da garagem em
 * cada estado.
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
  t.equal(await page.evaluate(`getComputedStyle(document.querySelector("#projects aside")).display`), "block", "o caso aparece abaixo, com um app aberto");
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
