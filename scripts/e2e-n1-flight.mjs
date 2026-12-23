/**
 * Casos de Como trabalho (o voo) e da Stack em scripts/e2e-site.mjs (change
 * n1-redesign, grupos 7 e 14): o voo fixado pela rolagem, que passa pelas
 * quatro cenas com o indicador enchendo, nos dois sentidos, sem anunciar
 * nada; a escolha de uma cena, que desliga a coreografia, deixa cheia só a
 * linha escolhida e solta o quadro onde o visitante está; o foco nos passos
 * ou na falha simulada, que encerra a rolagem sem perder o foco nem mudar o
 * estado do passo focado; as setas que dão a volta; a falha simulada pelo
 * teclado; o movimento reduzido escolhido no meio da visita; o
 * voo com movimento reduzido, sem JavaScript, no celular e no celular baixo (o
 * título nunca sob o topo); o sol e as luzes da cabine, que andam só com o voo
 * perto da tela; as áreas da Stack, legíveis sem JavaScript e no papel antes
 * da rolagem, o feixe e o túnel de vento a até 30 quadros por segundo, só na
 * tela e com a aba visível.
 *
 * As posições valem para qualquer tamanho de tela: tudo é medido da seção.
 */
import { readFileSync } from "node:fs";
import { site } from "./e2e-chrome.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const words = (locale) =>
  JSON.parse(readFileSync(new URL(`../src/dictionaries/${locale}.json`, import.meta.url), "utf8")).site.n1;
const PT = words("pt-BR");
const EN = words("en");

const METHOD = `document.getElementById("method")`;
const FRAME = `${METHOD}.querySelector("h2").parentElement`;
const SCENE = `${METHOD}.querySelector("[data-shown] h3")?.textContent`;
const SAID = `${METHOD}.querySelector("p[aria-live]").textContent`;
const steps = (label) => `[...${METHOD}.querySelectorAll('[role=group][aria-label=${JSON.stringify(label)}] button')]`;
const PRESSED = (label) => `${steps(label)}.findIndex((b) => b.getAttribute("aria-pressed") === "true")`;
/** As setas existem fora do celular. */
const ARROWS = `${METHOD}.querySelector('[aria-label="${PT.method.next}"], [aria-label="${EN.method.next}"]').checkVisibility()`;
const layer = (name) => `${METHOD}.querySelector('[data-layer="${name}"]')`;
const IRIS = `getComputedStyle(${layer("iris")}).opacity`;
/** O indicador: o quanto a linha de cada passo está cheia, pelo que se vê (a escala da linha, 0 a 1; a mesma linha da garagem). */
const LINES = (label) => `${steps(label)}.map((b) => {
  const t = getComputedStyle(b.querySelector("[data-pass-line]"), "::after").transform;
  return t === "none" ? 1 : Math.round(new DOMMatrix(t).a * 100) / 100;
})`;
/** O que a cena pinta: a transformação e a opacidade escritas em cada camada. */
const PAINT = `[...${METHOD}.querySelectorAll("[data-layer]")].map((el) => el.dataset.layer + " " + el.style.transform + " " + el.style.opacity).join(" | ")`;
/** A opacidade, na tela, das imagens de cada cena. */
const PICTURES = `Object.fromEntries(["cockpit", "deck", "intercom", "cabin"].map((name) => [name, Math.round(Number(getComputedStyle(${METHOD}.querySelector('[data-layer="' + name + '"]')).opacity) * 100) / 100]))`;
/** Cheia (1) só a linha `i`, as outras vazias: a escolha do visitante. */
const only = (i) => [0, 1, 2, 3].map((j) => (j === i ? 1 : 0));

/** Rola sem animação até `y` e espera o motor pintar. */
async function scrollTo(page, y) {
  await page.evaluate(`window.scrollTo({ top: ${y}, behavior: "instant" })`);
  await sleep(220);
}

/**
 * Onde a seção começa, quanto ela fica fixada (a altura dela menos a do
 * quadro) e a que altura o quadro prende (negativa quando ele é mais alto que
 * a tela e prende pela base).
 */
const PIN = `(() => {
  const section = ${METHOD}.getBoundingClientRect();
  const frame = ${FRAME}.getBoundingClientRect();
  const stick = parseFloat(getComputedStyle(${FRAME}).top) || 0;
  return { top: Math.round(section.top + scrollY), pin: Math.round(section.height - frame.height), stick: Math.round(stick) };
})()`;

/** A rolagem num ponto da passagem pelas cenas: 0 quando o quadro prende, 4 quando ele solta. */
const travelTo = ({ top, pin, stick }, travel) => Math.round(top - stick + (travel / 4) * pin);

/** Algum ancestral do quadro corta ou rola? Um só desliga o `sticky` sem erro (T10). */
const SCROLLING_ANCESTOR = `(() => {
  for (let el = ${FRAME}.parentElement; el && el !== document.documentElement; el = el.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(el);
    if ([overflowX, overflowY].some((o) => o === "auto" || o === "scroll" || o === "hidden")) return el.tagName + "." + el.className;
  }
  return null;
})()`;

/** Os deslocamentos de layout sem toque, clique ou tecla recente. */
const WATCH_SHIFTS = `(() => {
  window.__flightShifts = 0;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__flightShifts += entry.value;
  }).observe({ type: "layout-shift", buffered: true });
})();`;

/* ── a rolagem ──────────────────────────────────────────────────────────── */

async function byScroll(page, t) {
  const m = PT.method;
  await site(page, "/pt-BR", { before: WATCH_SHIFTS });
  t.equal(await page.evaluate(SCROLLING_ANCESTOR), null, "nenhum ancestral do quadro corta nem rola");
  const place = await page.evaluate(PIN);
  const vh = await page.evaluate("innerHeight");
  t.ok(place.pin >= 2.5 * vh, "a seção fica fixada por perto de uma tela por cena", `${place.pin} px, tela de ${vh}`);
  const at = (travel) => travelTo(place, travel);
  await scrollTo(page, place.top - Math.round(0.2 * vh));
  const shifts = await page.evaluate("window.__flightShifts");
  t.equal(await page.evaluate(SCENE), m.scenes[0].title, "chegando, Processo");
  t.equal(await page.evaluate(IRIS), "0", "a cabine do avião ainda não se abriu");
  t.equal(await page.evaluate(LINES(m.scenesLabel)), [0, 0, 0, 0], "e as quatro linhas do indicador estão vazias");

  const frameTops = [];
  for (const travel of [0.1, 2, 3.9]) {
    await scrollTo(page, at(travel));
    frameTops.push(Math.round(await page.evaluate(`${FRAME}.getBoundingClientRect().top`)));
  }
  t.ok(new Set(frameTops).size === 1, "o quadro fica parado enquanto a seção rola pelas quatro cenas", frameTops.join(", "));

  /* Descendo: no meio da parte de cada cena, a cena, o passo, as linhas e a imagem dela. */
  const front = [
    (p) => p.cockpit === 1 && p.intercom === 0 && p.cabin === 0,
    (p) => p.deck === 1 && p.intercom === 0 && p.cabin === 0,
    (p) => p.intercom === 1 && p.deck === 0 && p.cabin === 0,
    (p) => p.cabin === 1 && p.intercom === 0 && p.deck === 0,
  ];
  const painted = [];
  for (const i of [0, 1, 2, 3]) {
    await scrollTo(page, at(i + 0.5));
    const name = m.scenes[i].name;
    t.equal(await page.evaluate(SCENE), m.scenes[i].title, `descendo, a rolagem leva a ${name}`);
    t.equal(await page.evaluate(PRESSED(m.scenesLabel)), i, `${name}: o passo dela está pressionado`);
    const lines = await page.evaluate(LINES(m.scenesLabel));
    const expected = [0, 1, 2, 3].map((j) => (j < i ? 1 : j === i ? 0.5 : 0));
    t.ok(
      lines.every((line, j) => Math.abs(line - expected[j]) <= 0.03),
      `${name}: a linha dela pela metade, as de antes cheias e as seguintes vazias`,
      JSON.stringify(lines),
    );
    const pictures = await page.evaluate(PICTURES);
    t.ok(front[i](pictures), `${name}: a imagem dela na frente`, JSON.stringify(pictures));
    if (i === 1) t.ok(Number(await page.evaluate(IRIS)) > 0.99, "Agentes: a íris da cabine aberta");
    painted.push(await page.evaluate(PAINT));
  }
  await scrollTo(page, at(4));
  t.equal(await page.evaluate(SCENE), m.scenes[3].title, "no fim, Resiliência");
  t.equal(await page.evaluate(LINES(m.scenesLabel)), [1, 1, 1, 1], "e as quatro linhas cheias");

  /* Subindo: o mesmo quadro nos mesmos pontos, até Processo. */
  const back = [];
  for (const i of [3, 2, 1, 0]) {
    await scrollTo(page, at(i + 0.5));
    t.equal(await page.evaluate(SCENE), m.scenes[i].title, `subindo, ${m.scenes[i].name} de novo`);
    back.unshift(await page.evaluate(PAINT));
  }
  t.equal(back, painted, "subindo, cada ponto pinta o mesmo quadro que pintou descendo");
  await scrollTo(page, at(0));
  t.equal(await page.evaluate(SCENE), m.scenes[0].title, "rolando de volta, Processo");
  t.equal(await page.evaluate(LINES(m.scenesLabel)), [0, 0, 0, 0], "com as linhas vazias");
  t.equal(await page.evaluate(SAID), "", "nada foi anunciado durante a rolagem");
  t.ok((await page.evaluate("window.__flightShifts")) - shifts < 0.01, "nada se deslocou");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── a escolha ──────────────────────────────────────────────────────────── */

async function byChoice(page, t) {
  const m = PT.method;
  await site(page, "/pt-BR");
  const { root } = await page.call("DOM.getDocument", { depth: 0 });
  const { nodeIds } = await page.call("DOM.querySelectorAll", {
    nodeId: root.nodeId,
    selector: `#method [role=group][aria-label="${m.scenesLabel}"] button`,
  });
  const names = [];
  for (const nodeId of nodeIds) {
    const { nodes } = await page.call("Accessibility.getPartialAXTree", { nodeId, fetchRelatives: false });
    names.push(nodes[0]?.name?.value);
  }
  t.equal(names, m.scenes.map((s) => s.name), "cada passo se chama pelo nome da cena, sem o número colado");
  const place = await page.evaluate(PIN);
  await scrollTo(page, travelTo(place, 0.6));
  // `+ 0`: um -0 não volta do navegador como número.
  const frameTop = `Math.round(${FRAME}.getBoundingClientRect().top) + 0`;
  const before = await page.evaluate(frameTop);
  await page.click(`#method [aria-label="${m.scenesLabel}"] button:nth-child(3)`);
  const still = await page.evaluate(frameTop);
  t.ok(Math.abs(still - before) <= 1, "a escolha não move o quadro na tela", `${before} e ${still}`);
  await sleep(900);
  t.equal(await page.evaluate(SCENE), m.scenes[2].title, "escolhendo Liderança, a cena troca");
  // O trecho preso que sobrava sai com a escolha: o quadro anda com a página logo no primeiro passo, nos dois sentidos.
  for (const by of [300, -600]) {
    const was = await page.evaluate(frameTop);
    await page.evaluate(`window.scrollBy({ top: ${by}, behavior: "instant" })`);
    await sleep(220);
    const now = await page.evaluate(frameTop);
    t.ok(Math.abs(now - (was - by)) <= 1, `depois da escolha, ${by > 0 ? "descendo" : "subindo"} ${Math.abs(by)} px, o quadro anda o mesmo tanto`, `${was} e ${now}`);
  }
  t.equal(await page.evaluate(LINES(m.scenesLabel)), only(2), "e só a linha de Liderança fica cheia");
  const languages = m.languages.items.map((l) => `${l.name} ${l.level}`).join(" · ");
  t.ok(
    (await page.evaluate(`${METHOD}.querySelector("[data-shown]").innerText`)).includes(languages),
    `mostra "${languages}"`,
  );
  t.ok((await page.evaluate(SAID)).startsWith(m.scenes[2].title), "e a escolha é anunciada");
  for (const travel of [1.5, 3.5]) {
    await scrollTo(page, travelTo(place, travel));
    t.equal(await page.evaluate(SCENE), m.scenes[2].title, `depois da escolha, a rolagem não troca a cena (${travel})`);
  }
  t.equal(await page.evaluate(LINES(m.scenesLabel)), only(2), "nem as linhas");

  if (!(await page.evaluate(ARROWS))) {
    t.ok(true, "no celular, sem as setas: os passos bastam");
    await site(page, "/en");
    t.equal(
      await page.evaluate(`${steps(EN.method.scenesLabel)}.map((b) => [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim())`),
      ["Process", "Agents", "Leadership", "Resilience"],
      "em inglês, Process, Agents, Leadership e Resilience",
    );
    return;
  }
  await page.evaluate(`${METHOD}.querySelector('[aria-label="${m.next}"]').focus()`);
  await page.press("Enter");
  await sleep(300);
  t.equal(await page.evaluate(SCENE), m.scenes[3].title, '"Próxima cena" leva a Resiliência');
  await page.press("Enter");
  await sleep(300);
  t.equal(await page.evaluate(SCENE), m.scenes[0].title, "e de Resiliência volta a Processo");
  t.equal(await page.evaluate(`document.activeElement.getAttribute("aria-label")`), m.next, "o foco fica na seta");
  await page.press("Tab", { shift: true });
  await page.press("Enter");
  await sleep(300);
  t.equal(await page.evaluate(SCENE), m.scenes[3].title, '"Cena anterior" volta a Resiliência');

  await site(page, "/en");
  t.equal(
    await page.evaluate(`${steps(EN.method.scenesLabel)}.map((b) => [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim())`),
    ["Process", "Agents", "Leadership", "Resilience"],
    "em inglês, Process, Agents, Leadership e Resilience",
  );
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o foco que a rolagem não tira ──────────────────────────────────────── */

/**
 * O foco que entra na falha simulada ou nos passos encerra a passagem na cena
 * mostrada, sem anunciar nada: a rolagem não esconde o painel com o foco nem
 * muda o estado do passo focado (D37, como na garagem).
 */
async function focusStays(page, t) {
  const m = EN.method;
  await site(page, "/en");
  const place = await page.evaluate(PIN);
  await scrollTo(page, travelTo(place, 3.5));
  t.equal(await page.evaluate(SCENE), m.scenes[3].title, "a rolagem chega a Resiliência");
  await page.evaluate(`[...${METHOD}.querySelectorAll("[data-shown] button")].find((b) => b.textContent === ${JSON.stringify(m.failover.simulate)}).focus()`);
  await sleep(200);
  await page.evaluate(`window.scrollBy({ top: -800, behavior: "instant" })`);
  await sleep(400);
  const after = await page.evaluate(`({ focus: document.activeElement.textContent, scene: ${SCENE}, said: ${SAID} })`);
  t.equal(after, { focus: m.failover.simulate, scene: m.scenes[3].title, said: "" }, "com o foco em Simular falha, a rolagem para: o foco fica, Resiliência fica, nada é dito");
  await page.press("Enter");
  await sleep(200);
  t.equal(await page.evaluate(`document.activeElement.textContent`), m.failover.restore, "e o botão responde");

  await site(page, "/en");
  await scrollTo(page, travelTo(await page.evaluate(PIN), 1.6));
  await page.evaluate(`${steps(m.scenesLabel)}[1].focus()`);
  await sleep(200);
  const pressed = `${steps(m.scenesLabel)}[1].getAttribute("aria-pressed")`;
  const was = await page.evaluate(pressed);
  await page.press("PageDown");
  await sleep(600);
  t.equal(
    [await page.evaluate(pressed), await page.evaluate(PRESSED(m.scenesLabel)), await page.evaluate(SAID)],
    [was, 1, ""],
    "com o foco em Agentes, PageDown não muda o estado do passo focado e nada é dito",
  );
  t.equal(page.errors, [], "nenhum erro no console");
}

/** O movimento reduzido escolhido no meio da passagem: Processo, como numa carga com ele. */
async function reducedLater(page, t) {
  const m = EN.method;
  await site(page, "/en");
  await scrollTo(page, travelTo(await page.evaluate(PIN), 3.5));
  t.equal(await page.evaluate(SCENE), m.scenes[3].title, "a rolagem chega a Resiliência");
  await page.evaluate(`document.querySelector("footer button").click()`);
  await sleep(700);
  t.equal(await page.evaluate(`getComputedStyle(${FRAME}).position`), "relative", "com o movimento reduzido, nada preso");
  t.equal(
    [await page.evaluate(SCENE), await page.evaluate(PRESSED(m.scenesLabel)), await page.evaluate(LINES(m.scenesLabel)), await page.evaluate(SAID)],
    [m.scenes[0].title, 0, only(0), ""],
    "Processo, com a linha dele cheia, e nada dito",
  );
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── a falha simulada ───────────────────────────────────────────────────── */

async function outage(page, t) {
  for (const [locale, w] of [["pt-BR", PT], ["en", EN]]) {
    const f = w.method.failover;
    await site(page, `/${locale}`);
    const { top } = await page.evaluate(PIN);
    await scrollTo(page, top);
    await page.click(`#method [aria-label="${w.method.scenesLabel}"] button:nth-child(4)`);
    await sleep(900);
    const status = `${METHOD}.querySelector("[role=status]").textContent.replace(/\\s+/g, " ")`;
    t.ok((await page.evaluate(status)).includes(`${f.primary} · ${f.on}`), `${locale}: ${f.primary} · ${f.on}`);
    await page.evaluate(`[...${METHOD}.querySelectorAll("[data-shown] button")].find((b) => b.textContent === ${JSON.stringify(f.simulate)}).focus()`);
    await page.press("Enter");
    await sleep(200);
    const failing = await page.evaluate(status);
    t.ok(
      failing.includes(`${f.primary} · ${f.off}`) && failing.includes(`${f.replica} · ${f.on}`),
      `${locale}: "${f.simulate}" desliga a principal e liga a réplica`,
      failing,
    );
    t.equal(await page.evaluate(`document.activeElement.textContent`), f.restore, `${locale}: o foco fica no botão, agora "${f.restore}"`);
    await page.press(" ");
    await sleep(200);
    const restored = await page.evaluate(status);
    t.ok(
      restored.includes(`${f.primary} · ${f.on}`) && restored.includes(`${f.replica} · ${f.standby}`),
      `${locale}: "${f.restore}" volta ao normal`,
      restored,
    );
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── movimento reduzido, sem JavaScript, celular ────────────────────────── */

async function reduced(page, t) {
  await site(page, "/pt-BR", { motion: "reduce" });
  t.equal(await page.evaluate(`getComputedStyle(${FRAME}).position`), "relative", "a seção não fica presa na tela");
  const { top, pin } = await page.evaluate(PIN);
  t.equal(pin, 0, "nem reserva rolagem para o voo");
  await scrollTo(page, top);
  t.equal(await page.evaluate(IRIS), "0", "sem íris");
  t.equal(await page.evaluate(`${layer("cockpit")}.style.transform`), "", "sem mergulho");
  t.equal(await page.evaluate(LINES(PT.method.scenesLabel)), only(0), "a linha de Processo cheia, as outras vazias");
  await scrollTo(page, top + 400);
  t.equal(await page.evaluate(SCENE), PT.method.scenes[0].title, "a rolagem não troca a cena");
  const arrows = await page.evaluate(ARROWS);
  for (let i = 1; i <= 3; i++) {
    await page.click(
      arrows
        ? `#method [aria-label="${PT.method.next}"]`
        : `#method [aria-label="${PT.method.scenesLabel}"] button:nth-child(${i + 1})`,
    );
    await sleep(100);
    t.equal(await page.evaluate(SCENE), PT.method.scenes[i].title, `os controles levam à cena ${i + 1}, em ordem`);
    t.equal(await page.evaluate(LINES(PT.method.scenesLabel)), only(i), `e a linha dela fica cheia`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

async function withoutScript(page, t) {
  await page.call("Emulation.setScriptExecutionDisabled", { value: true });
  await page.open("/pt-BR");
  const titles = await page.evaluate(
    `[...${METHOD}.querySelectorAll("h3")].filter((h) => h.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map((h) => h.textContent)`,
  );
  t.equal(titles, PT.method.scenes.map((s) => s.title), "as quatro cenas, uma depois da outra");
  const tops = await page.evaluate(`[...${METHOD}.querySelectorAll("h3")].map((h) => h.getBoundingClientRect().top)`);
  t.ok(tops.every((y, i) => i === 0 || y > tops[i - 1] + 100), "sem uma cobrir a outra");
  t.ok(
    (await page.evaluate(`${METHOD}.innerText`)).includes(PT.method.languages.items.map((l) => `${l.name} ${l.level}`).join(" · ")),
    "com os idiomas",
  );
  t.ok(!(await page.evaluate(`${steps(PT.method.scenesLabel)}.some((b) => b.checkVisibility())`)), "sem os passos, que não responderiam");
  t.equal(
    await page.evaluate(`[...document.querySelectorAll("#stack details")].map((d) => d.open)`),
    [true, false, false, false],
    "a Stack abre com Backend",
  );
  await sleep(600);
  t.equal(await page.evaluate(OPEN_AREA), { opacity: "1", transform: "none" }, "e a área aberta se lê inteira, sem esperar o motor");
}

/** A área aberta da Stack: a revelação do acordeão terminada. */
const OPEN_AREA = `(() => {
  const { opacity, transform } = getComputedStyle(document.querySelector("#stack details[open] > div"));
  return { opacity, transform };
})()`;

/** No papel, antes de rolar até a Stack: a área aberta inteira, como na tela. */
async function stackOnPaper(page, t) {
  await site(page, "/pt-BR");
  await sleep(600);
  t.ok(!(await page.evaluate(`document.getElementById("stack").hasAttribute("data-near")`)), "a Stack longe da tela");
  await page.call("Emulation.setEmulatedMedia", { media: "print" });
  t.equal(await page.evaluate(OPEN_AREA), { opacity: "1", transform: "none" }, "no papel, a área aberta da Stack aparece inteira");
  await page.call("Emulation.setEmulatedMedia", { media: "" });
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o sol e as luzes da cabine ─────────────────────────────────────────── */

/** O sol e as luzes da cabine do avião, em CSS. */
const SUN = `getComputedStyle(${layer("sun")}).transform`;
const LOOPS = `[...${METHOD}.querySelectorAll('[data-layer="sun"], [data-layer="lights"]')].map((el) => el.getAnimations().map((a) => a.playState).join() || "nenhuma")`;

async function loops(page, t) {
  await site(page, "/pt-BR");
  t.equal(await page.evaluate(LOOPS), ["paused", "paused"], "longe da tela, o sol e as luzes param");
  await scrollTo(page, travelTo(await page.evaluate(PIN), 1.5));
  t.equal(await page.evaluate(LOOPS), ["running", "running"], "com o voo na tela, andam");
  const before = await page.evaluate(SUN);
  await sleep(800);
  t.ok(before !== (await page.evaluate(SUN)), "e o sol se move", before);
  await scrollTo(page, 0);
  t.equal(await page.evaluate(LOOPS), ["paused", "paused"], "de volta ao topo, param de novo");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o celular baixo ────────────────────────────────────────────────────── */

/** Onde ficam, na tela, a borda do topo, o título da seção, o texto mais alto das cenas e os passos. */
const PLACES = `(() => {
  const nav = ${METHOD}.querySelector('[role=group][aria-label=${JSON.stringify(PT.method.scenesLabel)}], [role=group][aria-label=${JSON.stringify(EN.method.scenesLabel)}]');
  const panels = ${METHOD}.querySelector("h3").parentElement.parentElement;
  return {
    head: Math.round(document.querySelector("header").getBoundingClientRect().bottom),
    title: Math.round(${METHOD}.querySelector("h2").getBoundingClientRect().top),
    words: Math.round(panels.getBoundingClientRect().bottom),
    steps: Math.round(nav.getBoundingClientRect().top),
    base: Math.round(nav.getBoundingClientRect().bottom),
    screen: innerHeight,
  };
})()`;

async function shortPhone(page, t) {
  for (const [width, height] of [[320, 568], [375, 667]]) {
    await page.density(2, { width, height, mobile: true });
    for (const locale of ["pt-BR", "en"]) {
      await site(page, `/${locale}`);
      const place = await page.evaluate(PIN);
      const seen = [];
      /* Chegando, e no meio de cada uma das quatro cenas. */
      for (const travel of [0, 0.5, 1.5, 2.5, 3.5]) {
        await scrollTo(page, travelTo(place, travel));
        seen.push(await page.evaluate(PLACES));
      }
      const label = `${width} × ${height}, ${locale}`;
      t.ok(seen.every((p) => p.title >= p.head), `${label}: o título da seção nunca fica sob o topo`, JSON.stringify(seen.map((p) => p.title)));
      t.ok(seen.every((p) => p.words <= p.steps && p.base <= p.screen), `${label}: o texto de cada cena cabe acima dos passos, e os passos na tela`, JSON.stringify(seen.map((p) => [p.words, p.steps, p.base])));
    }
  }
  await page.density(2, { width: 390, height: 844, mobile: true });
  await site(page, "/en");
  const { top } = await page.evaluate(PIN);
  await scrollTo(page, top);
  await page.click(`#method [aria-label="${EN.method.scenesLabel}"] button:nth-child(4)`);
  await sleep(900);
  const outage = await page.evaluate(`Math.round([...${METHOD}.querySelectorAll("[data-shown] button")].find((b) => b.textContent === ${JSON.stringify(EN.method.failover.simulate)}).getBoundingClientRect().height)`);
  t.ok(outage >= 44, `"${EN.method.failover.simulate}" tem 44 px de altura para o dedo`, `${outage} px`);
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Onde ficam o fim do texto da cena, o topo dos passos e a base da tela. */
const COVER = `(() => ({
  text: ${METHOD}.querySelector("[data-shown]").getBoundingClientRect().bottom,
  nav: ${METHOD}.querySelector('[role=group][aria-label=${JSON.stringify(PT.method.scenesLabel)}]').getBoundingClientRect().top,
  bottom: innerHeight,
}))()`;

async function phone(page, t) {
  await page.density(2, { width: 390, height: 844, mobile: true });
  await site(page, "/pt-BR");
  const place = await page.evaluate(PIN);
  /* Pela rolagem: o indicador nos quatro botões da base, e o texto de cada cena acima deles. */
  for (const i of [0, 1, 2, 3]) {
    await scrollTo(page, travelTo(place, i + 0.5));
    const name = PT.method.scenes[i].name;
    t.equal(await page.evaluate(SCENE), PT.method.scenes[i].title, `pela rolagem, ${name}`);
    const lines = await page.evaluate(LINES(PT.method.scenesLabel));
    t.ok(
      lines.every((line, j) => Math.abs(line - (j < i ? 1 : j === i ? 0.5 : 0)) <= 0.03),
      `${name}: o indicador nos botões da base`,
      JSON.stringify(lines),
    );
    const { text, nav, bottom } = await page.evaluate(COVER);
    t.ok(text <= nav && nav < bottom, `${name}: o texto não cobre os botões`, `${Math.round(text)} / ${Math.round(nav)}`);
  }
  await scrollTo(page, place.top);
  t.ok(!(await page.evaluate(`${METHOD}.querySelector('[aria-label="${PT.method.next}"]').checkVisibility()`)), "sem as setas");
  for (let i = 0; i < 4; i++) {
    await page.click(`#method [aria-label="${PT.method.scenesLabel}"] button:nth-child(${i + 1})`);
    await sleep(900);
    const { text, nav, bottom } = await page.evaluate(COVER);
    t.ok(text <= nav && nav < bottom, `${PT.method.scenes[i].name}: os quatro botões na base, e o texto não os cobre`, `${Math.round(text)} / ${Math.round(nav)}`);
  }
  await page.evaluate(`document.getElementById("stack").scrollIntoView({ behavior: "instant" })`);
  const art = await page.evaluate(`(() => {
    const art = document.querySelector("#stack canvas").parentElement.getBoundingClientRect();
    const tools = document.querySelector("#stack details").getBoundingClientRect();
    return { above: art.bottom <= tools.top, width: Math.round(art.width), frame: Math.round(document.querySelector("#stack h2").getBoundingClientRect().width) };
  })()`);
  t.ok(art.above && art.width >= art.frame, "na Stack, o carro fica acima das áreas, na largura da tela", JSON.stringify(art));
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── a Stack ────────────────────────────────────────────────────────────── */

const SCAN = `document.querySelector("#stack canvas").parentElement.style.getPropertyValue("--scan")`;
const OPEN = `[...document.querySelectorAll("#stack details")].map((d) => d.open)`;

async function areas(page, t) {
  await site(page, "/pt-BR");
  await page.evaluate(`document.getElementById("stack").scrollIntoView({ behavior: "instant" })`);
  await sleep(300);
  t.equal(await page.evaluate(OPEN), [true, false, false, false], "a primeira área vem aberta");
  const ai = PT.stack.areas[2];
  await page.evaluate(`document.querySelectorAll("#stack summary")[2].focus()`);
  await page.press("Enter");
  await sleep(400);
  t.equal(await page.evaluate(OPEN), [false, false, true, false], `pelo teclado, "${ai.name}" abre e Backend fecha`);
  t.ok(
    (await page.evaluate(`document.querySelectorAll("#stack details")[2].innerText`)).includes(ai.body),
    "com o texto da área",
  );
  t.equal(
    await page.evaluate(`[...document.querySelectorAll("#stack details")[2].querySelectorAll("li")].map((li) => li.textContent)`),
    ai.tech,
    "Python, Whisper, RAG, pgvector, Qdrant e LangGraph",
  );
  t.equal(await page.evaluate(SCAN), "62%", "o feixe vai à área escolhida");
  await page.press("Enter");
  await sleep(400);
  t.equal(await page.evaluate(OPEN), [false, false, false, false], "fechando, nenhuma fica aberta");
  t.equal(await page.evaluate(SCAN), "62%", "e o feixe fica onde estava");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Conta os quadros do túnel (cada um começa limpando o canvas), desde antes da página. */
const COUNT_DRAWS = `(() => {
  const clear = CanvasRenderingContext2D.prototype.clearRect;
  window.__tunnel = 0;
  CanvasRenderingContext2D.prototype.clearRect = function (...args) {
    if (this.canvas.closest?.("#stack")) window.__tunnel += 1;
    return clear.apply(this, args);
  };
})();`;
const DRAWS_IN = (ms) => `new Promise((done) => { const from = window.__tunnel; setTimeout(() => done(window.__tunnel - from), ${ms}); })`;
const setHidden = (hidden) =>
  `(() => { Object.defineProperty(document, "hidden", { value: ${hidden}, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); })()`;

async function tunnel(page, t) {
  await site(page, "/pt-BR", { before: COUNT_DRAWS });
  t.equal(await page.evaluate(DRAWS_IN(1000)), 0, "fora da tela, o túnel não é desenhado");
  await page.evaluate(`document.getElementById("stack").scrollIntoView({ behavior: "instant" })`);
  await sleep(400);
  const drawn = await page.evaluate(DRAWS_IN(2000));
  t.ok(drawn >= 30 && drawn <= 62, "na tela, até 30 quadros por segundo", `${drawn} em 2 s`);
  await page.evaluate(setHidden(true));
  t.equal(await page.evaluate(DRAWS_IN(1000)), 0, "com a aba oculta, nada");
  await page.evaluate(setHidden(false));
  t.ok((await page.evaluate(DRAWS_IN(1000))) > 0, "e volta com ela");

  await site(page, "/pt-BR", { motion: "reduce", before: COUNT_DRAWS });
  await page.evaluate(`document.getElementById("stack").scrollIntoView({ behavior: "instant" })`);
  await sleep(400);
  t.equal(await page.evaluate(DRAWS_IN(1500)), 0, "com movimento reduzido, um quadro parado");
  t.ok(await page.evaluate(`window.__tunnel > 0`), "que foi desenhado");
  t.equal(
    await page.evaluate(`getComputedStyle(document.querySelector("#stack canvas").nextElementSibling).transform`),
    "none",
    "e o carro não atravessa a cena",
  );
  t.equal(page.errors, [], "nenhum erro no console");
}

export function flightCases() {
  return [
    { name: "voo:rolagem", run: byScroll },
    { name: "voo:escolha", run: byChoice },
    { name: "voo:foco fica", run: focusStays },
    { name: "voo:movimento reduzido no meio da visita", run: reducedLater },
    { name: "voo:falha simulada", run: outage },
    { name: "voo:movimento reduzido", run: reduced },
    { name: "voo:sem JavaScript", run: withoutScript },
    { name: "voo:celular", run: phone },
    { name: "voo:celular baixo", run: shortPhone },
    { name: "voo:sol e luzes", run: loops },
    { name: "stack:áreas", run: areas },
    { name: "stack:no papel antes da rolagem", run: stackOnPaper },
    { name: "stack:túnel de vento", run: tunnel },
  ];
}
