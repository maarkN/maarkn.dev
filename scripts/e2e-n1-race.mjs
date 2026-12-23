/**
 * Casos da corrida do N1 em scripts/e2e-site.mjs (change n1-redesign, grupo
 * 4): a largada na carga e no botão, o carro pintado pelo HTML do servidor na
 * pose de saída (D28), a cena fixada que não recebe o ponteiro
 * (T10), o toque sobre o carro, o velocímetro de largura fixa, o túnel de
 * vento pelo teclado, o desempenho, o movimento reduzido, a página sem
 * JavaScript, os scripts que não chegam, o carro nítido de perto, as linhas
 * de ar paradas, o celular, as larguras do meio e o deslocamento de layout.
 *
 * Cada caso escolhe a própria viewport. Roda contra `pnpm start` (ou o dev):
 *   node scripts/e2e-site.mjs --only n1:corrida
 */
import { site } from "./e2e-chrome.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
const RACE = `${$("[data-race=art]")}.parentElement`;
const DIAL = `${$("[data-race=speed]")}.textContent`;
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

/** Anota o velocímetro a cada quadro, desde antes dos scripts da página. */
const SAMPLE_DIAL = `(() => {
  window.__dial = [];
  const tick = () => {
    const speed = document.querySelector("[data-race=speed]");
    if (speed) window.__dial.push(speed.textContent);
    if (window.__dial.length < 600) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();`;

/** O deslocamento de layout somado, só do que está dentro da corrida. */
const COUNT_SHIFTS = `(() => {
  window.__shift = 0;
  window.__shifts = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.hadRecentInput) continue;
      const inside = entry.sources.some((s) => s.node && s.node.closest?.("[data-race], #start, #engineering, #performance"));
      if (!inside) continue;
      window.__shift += entry.value;
      window.__shifts.push(entry.sources.map((s) => s.node?.className || s.node?.nodeName).join(" + "));
    }
  }).observe({ type: "layout-shift", buffered: true });
})();`;

async function size(page, { width, height }, mobile = false) {
  await page.density(1, { width, height, mobile });
}

const peak = (samples) => Math.max(0, ...samples.map(Number).filter((n) => !Number.isNaN(n)));

/* ── a largada ──────────────────────────────────────────────────────────── */

async function launchOnLoad(page, t) {
  await size(page, DESKTOP);
  await site(page, "/pt-BR", { before: SAMPLE_DIAL });
  await page.waitFor(`${RACE}.dataset.launch`, "a cena decidir a largada", 8000);
  t.equal(await page.evaluate(`${RACE}.dataset.launch`), "go", "no topo, o carro larga na carga");
  await sleep(2600);
  const samples = await page.evaluate("window.__dial");
  t.ok(peak(samples) > 150, "o velocímetro sobe com a largada", `pico ${peak(samples)}`);
  t.equal(await page.evaluate(DIAL), "080", "e volta a 080");
  t.equal(await page.evaluate(`getComputedStyle(${$("[data-race=car]")}).opacity`), "1", "o carro fica na pista");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Nenhuma animação de Web Animations no carro: a largada não rodou. */
const CAR_RUNS = `${$("[data-race=car]")}.getAnimations().filter((a) => !a.animationName).length`;

/** A cada quadro, desde antes dos scripts: o velocímetro, a opacidade da arte e o ângulo da pista. */
const SAMPLE_SCENE = `(() => {
  window.__scene = [];
  const tick = () => {
    const art = document.querySelector("[data-race=art]");
    const lane = document.querySelector("[data-race=lane]");
    const speed = document.querySelector("[data-race=speed]");
    if (art && lane && speed) {
      const angle = (lane.style.transform.match(/rotate\\(([-\\d.]+)deg\\)/) || [, "css"])[1];
      window.__scene.push([speed.textContent, Number(getComputedStyle(art).opacity).toFixed(2), angle, Math.round(scrollY)].join("|"));
    }
    if (window.__scene.length < 400) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();`;

/**
 * A cada quadro, desde antes dos scripts: a posição do carro (em % da altura,
 * a largada vai de 103 a 0), a opacidade dele e se a imagem já chegou; e os
 * candidatos a maior pintura (LCP).
 */
const SAMPLE_CAR = `(() => {
  window.__car = [];
  window.__lcp = [];
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      window.__lcp.push({
        time: Math.round(e.startTime),
        size: e.size,
        car: !!e.element?.closest?.("[data-race=car]"),
        scene: !!e.element?.closest?.("[data-race=car], [data-race=art]"),
        url: e.url || "",
      });
    }
  }).observe({ type: "largest-contentful-paint", buffered: true });
  const tick = () => {
    const car = document.querySelector("[data-race=car]");
    const img = car && car.querySelector("img");
    if (car && img && car.offsetHeight > 0) {
      const style = getComputedStyle(car);
      const y = new DOMMatrix(style.transform === "none" ? undefined : style.transform).m42;
      window.__car.push([Math.round((y / car.offsetHeight) * 1000) / 10, style.opacity, img.complete && img.naturalWidth > 0 ? 1 : 0].join("|"));
    }
    if (window.__car.length < 900) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();`;

/** A área do carro dentro da tela e a do nome, em px². */
const AREAS = `(() => {
  const seen = (el) => {
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.min(innerWidth, r.right) - Math.max(0, r.left)) * Math.max(0, Math.min(innerHeight, r.bottom) - Math.max(0, r.top));
  };
  return { car: Math.round(seen(${$("[data-race=car] img")})), name: Math.round(seen(document.querySelector("h1"))) };
})()`;

/**
 * D28: o HTML do servidor já pinta o carro na pose de saída da largada, dentro
 * da tela, sem esperar os scripts; a largada sai dessa pose e anima só
 * `transform`. Com os scripts bloqueados, o carro aparece quando a imagem
 * chega e, 5 s depois, larga sozinho. O maior elemento pintado (o LCP) é uma
 * imagem da cena, pintada quando chega: no celular o carro, maior que o nome;
 * em 1440 px a pista, atrás dele.
 */
async function carOnFirstPaint(page, t) {
  await page.beforeLoad(SAMPLE_CAR);
  for (const viewport of [DESKTOP, PHONE]) {
    await size(page, viewport);
    await page.call("Network.enable");
    await page.call("Network.setBlockedURLs", { urls: ["*/_next/static/chunks/*.js"] });
    await page.open("/en");
    await page.waitFor(`${$("[data-race=car] img")}.complete`, "a imagem do carro chegar", 8000);
    await sleep(700);
    const at = `${viewport.width} px`;
    const frames = (await page.evaluate("window.__car")).map((f) => f.split("|"));
    const drawn = frames.filter((f) => f[2] === "1");
    t.ok(drawn.length > 0, `${at}: a imagem do carro chega antes dos scripts`);
    t.equal(
      [...new Set(drawn.map((f) => `${Math.round(Number(f[0]))}|${f[1]}`))],
      ["103|1"],
      `${at}: pintado na pose de saída, sem esperar por opacidade`,
    );
    const lcp = await page.evaluate("window.__lcp");
    const last = lcp.at(-1);
    if (viewport === PHONE) {
      const areas = await page.evaluate(AREAS);
      t.ok(areas.car > areas.name, `${at}: a parte do carro na tela é maior que o nome`, JSON.stringify(areas));
      t.ok(!!last?.car, `${at}: o maior elemento pintado é o carro`, JSON.stringify(lcp));
    } else {
      t.ok(!!last?.scene, `${at}: o maior elemento pintado é uma imagem da cena`, JSON.stringify(lcp));
    }
    const arrived = await page.evaluate(
      `Math.round(performance.getEntriesByName(${JSON.stringify(last?.url ?? "")})[0]?.responseEnd ?? 0)`,
    );
    t.ok(!!last && arrived > 0 && last.time - arrived < 250, `${at}: pintado quando a imagem chega, não depois`, `LCP ${last?.time} ms, imagem ${arrived} ms`);
    t.equal(await page.evaluate(`${RACE}.hasAttribute("data-ready")`), false, `${at}: e nenhum script da página rodou`);
    await sleep(5000 + 1700);
    const parked = await page.evaluate(`(() => {
      const car = ${$("[data-race=car]")}, ground = ${$("[data-race=ground]")};
      const still = getComputedStyle(ground).translate.split(" ").every((value) => parseFloat(value) === 0);
      return [Math.round(new DOMMatrix(getComputedStyle(car).transform === "none" ? undefined : getComputedStyle(car).transform).m42), still];
    })()`);
    t.equal(parked, [0, true], `${at}: sem scripts por 5 s, o carro larga sozinho e para na pista`, JSON.stringify(parked));
    await page.call("Network.setBlockedURLs", { urls: [] });
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/** A largada da carga sai da pose em que o servidor pintou o carro: nenhum salto. */
async function launchFromFirstPaint(page, t) {
  await size(page, DESKTOP);
  await site(page, "/en", { before: SAMPLE_CAR });
  await page.waitFor(`${RACE}.dataset.launch`, "a cena decidir a largada", 8000);
  await sleep(1700);
  t.equal(await page.evaluate(`${RACE}.dataset.launch`), "go", "no topo, o carro larga");
  const poses = (await page.evaluate("window.__car")).map((f) => f.split("|")).filter((f) => f[2] === "1").map((f) => Number(f[0]));
  t.equal(Math.round(poses[0]), 103, "o primeiro quadro com a imagem é a pose de saída", poses.slice(0, 6).join(", "));
  t.equal(Math.round(poses.at(-1)), 0, "e a largada termina na pista");
  const jump = Math.max(0, ...poses.slice(1).map((y, i) => Math.abs(y - poses[i])));
  t.ok(jump < 60, "sem salto entre a pose do servidor e a largada", `maior passo ${jump}%`);
  t.equal(page.errors, [], "nenhum erro no console");
}

async function noLaunchScrolled(page, t) {
  await size(page, DESKTOP);
  /* A âncora rola suave (`scroll-behavior: smooth`). A cena espera essa
     rolagem parar, escondida, e aparece já no quadro da seção: o velocímetro
     não a lê como a de um visitante, e nada das cenas do caminho aparece. */
  await site(page, "/pt-BR#engineering", { before: SAMPLE_SCENE });
  await page.waitFor(`${RACE}.dataset.launch`, "a cena decidir a largada", 8000);
  t.equal(await page.evaluate(`${RACE}.dataset.launch`), "parked", "aberta por uma âncora, não há largada");
  t.equal(await page.evaluate(CAR_RUNS), 0, "o carro não sai de baixo da pista");
  await sleep(2500);
  t.equal(await page.evaluate(DIAL), "080", "o velocímetro assenta em 080");
  const angle = await page.evaluate(`${$("[data-race=lane]")}.style.transform`);
  t.ok(!/rotate\(32deg\)/.test(angle), "e a cena está no quadro da posição, não no da grelha", angle);
  const frames = (await page.evaluate("window.__scene")).map((f) => f.split("|"));
  const last = frames.at(-1);
  t.ok(Number(last[3]) > 600, "a página rolou até a engenharia", last[3]);
  t.equal([...new Set(frames.map((f) => f[0]))], ["080"], "o velocímetro não lê a rolagem da âncora");
  const shown = frames.filter((f) => Number(f[1]) > 0.01);
  const wrong = shown.filter((f) => f[2] !== last[2] || Math.abs(Number(f[3]) - Number(last[3])) > 2);
  t.equal(wrong.length, 0, "a arte só aparece parada, no quadro da seção", wrong.slice(0, 4).map((f) => f.join("|")).join(", "));

  /* Recarregada no meio da página, o navegador devolve a posição antes da hidratação. */
  await page.evaluate(`history.replaceState(null, "", "/pt-BR"); scrollTo({ top: 1800, behavior: "instant" })`);
  await sleep(300);
  await page.beforeLoad(SAMPLE_DIAL);
  await page.reload();
  await page.waitFor(`${RACE}.dataset.launch`, "a cena decidir a largada", 8000);
  t.equal(await page.evaluate(`${RACE}.dataset.launch`), "parked", "recarregada no meio da página, também não");
  t.equal(await page.evaluate(CAR_RUNS), 0, "o carro fica parado");
  await sleep(1200);
  t.equal([...new Set(await page.evaluate("window.__dial"))], ["080"], "e o velocímetro não se move");
  t.equal(page.errors, [], "nenhum erro no console");
}

async function replay(page, t) {
  await size(page, DESKTOP);
  await site(page, "/en", { before: SAMPLE_DIAL });
  await page.waitFor(`${RACE}.dataset.launch`, "a cena decidir a largada", 8000);
  await sleep(2600);
  const button = `${$('button[aria-label="Replay launch"]')}`;
  t.ok(await page.evaluate(`${button}.checkVisibility()`), '"Replay launch" está visível');
  await page.evaluate(`${button}.focus(); window.__dial = []; requestAnimationFrame(function tick() { window.__dial.push(${DIAL}); if (window.__dial.length < 300) requestAnimationFrame(tick); })`);
  await page.press("Enter");
  await sleep(900);
  t.ok(peak(await page.evaluate("window.__dial")) > 150, "pelo teclado, a largada acontece de novo");
  t.ok(await page.evaluate(`document.activeElement === ${button}`), "e o foco fica no botão");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── a cena fixada, que não recebe o ponteiro (T10) ─────────────────────── */

async function sticky(page, t) {
  await size(page, DESKTOP);
  await site(page, "/pt-BR");
  const scrollers = await page.evaluate(`(() => {
    const out = [];
    for (let el = ${$("[data-race=art]")}.parentElement; el; el = el.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(el);
      if ([overflowX, overflowY].some((o) => o === "hidden" || o === "auto" || o === "scroll")) out.push(el.tagName + "." + el.className + " " + overflowX + "/" + overflowY);
    }
    return out;
  })()`);
  t.equal(scrollers, [], "nenhum ancestral da arte rola ou esconde o que passa");
  const tops = [];
  for (const y of [0, 450, 1300, 2100]) {
    await page.evaluate(`scrollTo({ top: ${y}, behavior: "instant" })`);
    await sleep(120);
    tops.push(Math.round(await page.evaluate(`${$("[data-race=art]")}.getBoundingClientRect().top`)));
  }
  t.equal(tops, [0, 0, 0, 0], "a arte fica parada enquanto as três voltas passam");
  await page.evaluate(`scrollTo({ top: 0, behavior: "instant" })`);
  await sleep(200);
  const art = await page.evaluate(`(() => {
    const art = ${$("[data-race=art]")};
    const car = art.querySelector("img").getBoundingClientRect();
    const hit = document.elementFromPoint(car.left + car.width / 2, car.top + car.height / 2);
    return { hidden: art.getAttribute("aria-hidden"), events: getComputedStyle(art).pointerEvents, hitArt: art.contains(hit) };
  })()`);
  t.equal(art.hidden, "true", "a cena não é lida por tecnologia assistiva");
  t.equal(art.events, "none", "nem recebe o ponteiro");
  t.equal(art.hitArt, false, "o ponto sobre o carro é da página, não da cena");
  await page.click('#start a[href="/pt-BR#projects"]');
  await page.waitFor(`location.hash === "#projects"`, "chegar a Projetos", 6000).catch(() => {});
  t.equal(await page.evaluate("location.hash"), "#projects", '"Ver projetos", sobre a cena, recebe o clique');
  t.equal(page.errors, [], "nenhum erro no console");
}

async function touchOverCar(page, t) {
  await page.call("Emulation.setTouchEmulationEnabled", { enabled: true });
  await size(page, PHONE, true);
  await site(page, "/pt-BR");
  await sleep(300);
  const car = await page.evaluate(`(() => { const r = ${$("[data-race=art] img")}.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  await page.call("Input.synthesizeScrollGesture", { x: car.x, y: car.y, yDistance: -400, gestureSourceType: "touch", speed: 1200 });
  await sleep(500);
  t.ok((await page.evaluate("scrollY")) > 150, "tocar e arrastar sobre o carro rola a página", `scrollY ${await page.evaluate("scrollY")}`);
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o velocímetro ──────────────────────────────────────────────────────── */

async function steadyDial(page, t) {
  for (const viewport of [DESKTOP, PHONE]) {
    await size(page, viewport);
    await site(page, "/en", {
      before: `(() => {
        window.__boxes = [];
        const tick = () => {
          const speed = document.querySelector("[data-race=speed]");
          const replay = document.querySelector('button[aria-label="Replay launch"]');
          if (speed && replay) window.__boxes.push([speed.textContent, speed.getBoundingClientRect().width.toFixed(2), replay.getBoundingClientRect().left.toFixed(2)].join("|"));
          if (window.__boxes.length < 400) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      })();`,
    });
    await sleep(2600);
    const boxes = await page.evaluate("window.__boxes");
    const digits = new Set(boxes.map((b) => b.split("|")[0]));
    const widths = new Set(boxes.map((b) => b.split("|")[1]));
    const lefts = new Set(boxes.map((b) => b.split("|")[2]));
    t.ok(digits.size > 3, `${viewport.width} px: o número muda durante a largada`, [...digits].join(" "));
    t.equal([...widths].length, 1, `${viewport.width} px: com a mesma largura`);
    t.equal([...lefts].length, 1, `${viewport.width} px: e nada ao lado se move`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o túnel de vento ───────────────────────────────────────────────────── */

async function windByKeyboard(page, t) {
  await size(page, DESKTOP);
  await site(page, "/pt-BR");
  await page.evaluate(`scrollTo({ top: ${$("#engineering")}.offsetTop, behavior: "instant" })`);
  await sleep(300);
  const range = $("#engineering input[type=range]");
  await page.evaluate(`${range}.focus()`);
  const state = () => page.evaluate(`[${range}.value, ${range}.getAttribute("aria-valuetext"), ${range}.closest("[data-js]").querySelector("output").textContent, ${$("[data-race=flow]")}.style.getPropertyValue("--wind")]`);
  t.equal((await state()).slice(0, 2), ["180", "180 km/h"], "começa em 180 km/h");
  await page.press("ArrowRight");
  t.equal((await state()).slice(0, 3), ["185", "185 km/h", "185 km/h"], "a seta anda de 5 em 5 e o valor é dito");
  await page.press("End");
  await page.press("ArrowRight");
  const top = await state();
  t.equal(top.slice(0, 2), ["360", "360 km/h"], "para em 360");
  await page.press("Home");
  await page.press("ArrowLeft");
  const bottom = await state();
  t.equal(bottom.slice(0, 2), ["40", "40 km/h"], "e em 40");
  t.ok(parseFloat(bottom[3]) > parseFloat(top[3]), "as linhas de ar correm mais devagar com menos vento", `${top[3]} → ${bottom[3]}`);
  const flow = await page.evaluate(`getComputedStyle(${$("[data-race=flow]")}).opacity`);
  t.ok(Number(flow) > 0, "e aparecem sobre o carro na engenharia", flow);
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o desempenho ───────────────────────────────────────────────────────── */

const CHIPS = `[...document.querySelectorAll("#performance [role=group] button")]`;
const RESULT = `[...${$("#performance [aria-live=polite]")}.children].filter((el) => !el.classList.contains("sr-only")).map((el) => el.textContent.trim()).filter(Boolean)`;

async function benchmark(page, t) {
  await size(page, DESKTOP);
  await site(page, "/pt-BR");
  await page.evaluate(`scrollTo({ top: ${$("#performance")}.offsetTop, behavior: "instant" })`);
  await sleep(400);
  t.equal(await page.evaluate(`${CHIPS}.map((b) => b.getAttribute("aria-pressed"))`), ["true", "false", "false"], "a primeira operação vem escolhida");
  t.equal(await page.evaluate(RESULT), ["2.419 ms", "18,8 ms"], '"2.419 ms → 18,8 ms" em português');
  await page.click("#performance [role=group] button:nth-child(3)");
  const entering = await page.evaluate(`${$("#performance [aria-live=polite]")}.getAnimations().map((a) => a.effect.getKeyframes().map((k) => k.opacity + " " + k.transform).join(" → "))`);
  t.equal(entering, ["0.1 translateY(10px) → 1 none"], "o resultado entra de novo, subindo, junto com a barra");
  await sleep(1100);
  t.equal(await page.evaluate(`${CHIPS}.map((b) => b.getAttribute("aria-pressed"))`), ["false", "false", "true"], "a escolhida fica pressionada");
  t.equal(await page.evaluate(RESULT), ["3.416 ms", "0,2 ms"], 'e o resultado passa a "3.416 ms → 0,2 ms"');
  t.ok((await page.evaluate(`${$("#performance [aria-live=polite]")}.textContent`)).includes("Tempo de espera"), "dito com o nome da operação");
  const bar = await page.evaluate(`(() => {
    const after = ${$("#performance [aria-live=polite] + span[aria-hidden] > span:last-child")};
    const fill = after.querySelector("i").getBoundingClientRect().width;
    const least = parseFloat(getComputedStyle(after, "::before").width);
    return Math.max(fill, least);
  })()`);
  t.ok(bar >= 4, "a barra do depois não some", `${bar.toFixed(2)} px`);
  t.ok(/rotate\(-14deg\)/.test(await page.evaluate(`${$("[data-race=inspection]")}.style.transform`)), "a câmera de inspeção vai a outra parte do carro");
  await page.press("Tab", { shift: true });
  t.equal(await page.evaluate(`document.activeElement.textContent`), "Não lidas", "o foco anda pelas operações");

  await size(page, PHONE);
  await site(page, "/en");
  await page.evaluate(`scrollTo({ top: ${$("#performance")}.offsetTop, behavior: "instant" })`);
  await sleep(400);
  t.equal(await page.evaluate(RESULT), ["2,419 ms", "18.8 ms"], '"2,419 ms → 18.8 ms" em inglês');
  await page.click("#performance [role=group] button:nth-child(2)");
  await sleep(1100);
  t.equal(await page.evaluate(`${$("[data-race=inspection]")}.style.transform`), "none", "em 390 px a câmera não se move");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── movimento reduzido ─────────────────────────────────────────────────── */

async function reduced(page, t) {
  await size(page, DESKTOP);
  await site(page, "/en", { motion: "reduce", before: SAMPLE_DIAL });
  await sleep(1200);
  t.equal(await page.evaluate(`document.documentElement.dataset.motion`), "reduce", "o movimento está reduzido");
  t.equal(await page.evaluate(`${RACE}.dataset.launch`), "parked", "não há largada");
  const running = await page.evaluate(`document.getAnimations().filter((a) => ${RACE}.contains(a.effect?.target)).map((a) => a.animationName || "waapi")`);
  t.equal(running, [], "nada anima na corrida");
  t.equal(await page.evaluate(`getComputedStyle(${$('button[aria-label="Replay launch"]')}).display`), "none", '"Replay launch" não aparece');
  t.equal(await page.evaluate(`getComputedStyle(${$("[data-race=flow]")}).display`), "none", "nem as linhas de ar");
  const still = await page.evaluate(`${$("[data-race=lane]")}.style.transform`);
  for (const y of [900, 1800]) {
    await page.evaluate(`scrollTo({ top: ${y}, behavior: "instant" })`);
    await sleep(250);
    t.equal(await page.evaluate(`${$("[data-race=lane]")}.style.transform`), still, `em ${y} px a cena é o quadro de repouso`);
  }
  t.equal([...new Set(await page.evaluate("window.__dial"))], ["080"], "o velocímetro fica em 080");
  t.equal(await page.evaluate(`getComputedStyle(${$("#engineering input[type=range]")}).visibility`), "visible", "o túnel continua mostrando a velocidade");
  t.ok((await page.evaluate(`${$("[data-race=art]")}.getBoundingClientRect().bottom`)) <= 0, "parada, a arte não se fixa: sai com a abertura");

  await size(page, PHONE);
  await site(page, "/pt-BR", { motion: "reduce" });
  await page.evaluate(`scrollTo({ top: ${$("#engineering")}.offsetTop, behavior: "instant" })`);
  await sleep(300);
  const phone = await page.evaluate(`(() => {
    const control = ${$("#engineering input[type=range]")}.getBoundingClientRect();
    const car = ${$("[data-race=art] img")}.getBoundingClientRect();
    return { control: Math.round(control.bottom), car: Math.round(car.top), carBottom: Math.round(car.bottom) };
  })()`);
  t.ok(phone.carBottom <= 0 || phone.car >= phone.control, "em 390 px, o túnel e o controle não ficam sobre o carro", JSON.stringify(phone));
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── sem JavaScript ─────────────────────────────────────────────────────── */

async function withoutScript(page, t) {
  await size(page, DESKTOP);
  await page.call("Emulation.setScriptExecutionDisabled", { value: true });
  await page.open("/pt-BR");
  const seen = await page.evaluate(`(() => {
    const shows = (el) => !!el && el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().width > 0;
    return {
      h1: document.querySelector("h1").textContent,
      place: ${$("#start p")}.textContent,
      car: getComputedStyle(${$("[data-race=car]")}).opacity,
      list: [...document.querySelectorAll("#performance dl > div")].filter(shows).length,
      wind: shows(${$("#engineering input[type=range]")}),
      bench: shows(${$("#performance [role=group]")}),
      replay: shows(${$('button[aria-label="Repetir largada"]')}),
      projects: ${$('#start a[href="/pt-BR#projects"]')} !== null,
      cv: ${$('#start a[href="/cv/marco-filho.pdf"][download]')} !== null,
    };
  })()`);
  t.equal(seen.h1, "Marco Filho.", "o nome é o título");
  t.equal(seen.place, "Goiânia, Brasil", "a localização sem hora");
  t.equal(seen.car, "1", "o carro aparece parado na pista");
  t.equal(seen.list, 3, "as três operações, cada uma com o antes e o depois");
  t.equal([seen.wind, seen.bench, seen.replay], [false, false, false], "o túnel, as escolhas e o botão não aparecem");
  t.ok(seen.projects && seen.cv, "as duas ações são links");
}

/* ── os scripts que não chegam ──────────────────────────────────────────── */

async function lateScripts(page, t) {
  await size(page, DESKTOP);
  /* JavaScript ligado, mas os pedaços da página nunca chegam (um erro de rede). */
  await page.call("Network.enable");
  await page.call("Network.setBlockedURLs", { urls: ["*/_next/static/chunks/*.js"] });
  await page.open("/pt-BR#performance");
  await sleep(1200);
  const before = await page.evaluate(`getComputedStyle(${$("[data-race=art]")}).opacity`);
  t.equal(before, "0", "no começo, aberta numa âncora, a arte espera pelos scripts");
  t.ok(await page.evaluate(`${$("#performance [aria-live=polite]")}.checkVisibility({ visibilityProperty: true })`), "o primeiro resultado já se lê, só as escolhas esperam");
  await sleep(5600);
  const after = await page.evaluate(`(() => {
    const shows = (el) => !!el && el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().height > 0;
    return {
      car: getComputedStyle(${$("[data-race=car]")}).opacity,
      pose: Math.round(new DOMMatrix(getComputedStyle(${$("[data-race=car]")}).transform === "none" ? undefined : getComputedStyle(${$("[data-race=car]")}).transform).m42),
      art: getComputedStyle(${$("[data-race=art]")}).opacity,
      list: [...document.querySelectorAll("#performance dl > div")].filter(shows).length,
      bench: shows(${$("#performance [aria-live=polite]")}),
    };
  })()`);
  t.equal([after.car, after.art], ["1", "1"], "depois de 5 s sem scripts, a arte aparece, com o carro");
  t.equal(after.pose, 0, "e o carro na pista, não na pose de saída");
  t.equal(after.list, 3, "e as três operações aparecem no lugar das escolhas");
  t.equal(after.bench, false, "sem o resultado duplicado");
  await page.call("Network.setBlockedURLs", { urls: [] });
}

/* ── o carro nítido de perto ────────────────────────────────────────────── */

async function sharpCar(page, t) {
  await size(page, DESKTOP);
  await site(page, "/en");
  await page.waitFor(`${RACE}.dataset.launch`, "a cena decidir a largada", 8000);
  const first = await page.evaluate(`${$("[data-race=art] img")}.currentSrc`);
  t.ok(/top-640/.test(first), "a primeira pintura usa o carro leve", first);
  await sleep(2500);
  await page.scroll({ to: 1800 });
  await page.waitFor(`/top-960/.test(${$("[data-race=art] img")}.currentSrc)`, "o carro nítido entrar", 8000).catch(() => {});
  t.ok(/top-960/.test(await page.evaluate(`${$("[data-race=art] img")}.currentSrc`)), "de perto, na engenharia, o carro nítido");
  const order = await page.evaluate(`(() => {
    const entries = performance.getEntriesByType("resource");
    const light = entries.find((e) => /top-640/.test(e.name));
    const sharp = entries.find((e) => /top-960/.test(e.name));
    return light && sharp ? Math.round(sharp.startTime - light.responseEnd) : null;
  })()`);
  t.ok(order !== null && order >= 0, "pedido só depois de o leve chegar", `${order} ms depois`);
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── as linhas de ar paradas ────────────────────────────────────────────── */

async function stillAirflow(page, t) {
  await size(page, DESKTOP);
  await site(page, "/pt-BR");
  await page.scroll({ to: 900 });
  await sleep(400);
  const state = () => page.evaluate(`[${$("[data-race=flow]")}.hasAttribute("data-still"), [...new Set(${$("[data-race=flow] path")}.getAnimations().map((a) => a.playState))].join()]`);
  t.equal(await state(), [false, "running"], "na engenharia as linhas de ar correm");
  await sleep(6600);
  t.equal(await state(), [true, "paused"], "com o visitante parado por 6 s, elas param (não repintam à toa)");
  await page.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 400, y: 400 });
  await sleep(100);
  t.equal(await state(), [false, "running"], "e voltam com o ponteiro");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── o celular e as larguras do meio ────────────────────────────────────── */

async function phone(page, t) {
  await size(page, PHONE);
  await site(page, "/pt-BR");
  await sleep(1800);
  const layout = await page.evaluate(`(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    const h1 = box("h1"), lead = box("[data-race=lead]"), actions = box("[data-race=actions]"), lane = box("[data-race=lane]");
    const visible = (el) => !!el && el.checkVisibility() && el.getBoundingClientRect().width > 0;
    const start = document.getElementById("start");
    return {
      oneLine: h1.height < parseFloat(getComputedStyle(document.querySelector("h1")).fontSize) * 1.5,
      center: (lane.top + lane.bottom) / 2,
      leadBottom: lead.bottom,
      actionsTop: actions.top,
      nearBase: innerHeight - actions.bottom,
      overview: [...start.querySelectorAll("a, button")].some((el) => el.textContent.trim() === "Resumo" && visible(el)),
      hint: [...start.querySelectorAll("a")].some((el) => el.textContent.trim() === "Role para explorar" && visible(el)),
    };
  })()`);
  t.ok(layout.oneLine, "o nome cabe numa linha");
  t.ok(layout.center > layout.leadBottom && layout.center < layout.actionsTop, "o carro fica entre a frase de apoio e as ações", JSON.stringify(layout));
  t.ok(layout.nearBase < 200, "as ações ficam perto da base da tela", `${Math.round(layout.nearBase)} px`);
  t.ok(layout.overview && !layout.hint, '"Resumo" no lugar de "Role para explorar"');
  t.equal(page.errors, [], "nenhum erro no console");
}

async function widths(page, t) {
  for (const viewport of [
    { width: 320, height: 640 },
    { width: 768, height: 1024 },
    { width: 1031, height: 710 },
    { width: 1920, height: 1080 },
  ]) {
    await size(page, viewport);
    for (const locale of ["pt-BR", "en"]) {
      await site(page, `/${locale}`);
      await sleep(900);
      const seen = await page.evaluate(`(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect();
        const foot = box("[data-race=foot]");
        const visible = [...document.querySelectorAll("[data-race=foot] > *")].filter((el) => el.checkVisibility() && el.getBoundingClientRect().width > 0).map((el) => el.getBoundingClientRect());
        return {
          footGap: Math.min(...visible.slice(1).map((r, i) => r.left - visible[i].right)),
          wide: document.scrollingElement.scrollWidth - innerWidth,
          h1: box("h1").bottom <= innerHeight,
          leadOverActions: box("[data-race=lead]").bottom - box("[data-race=actions]").top,
          actionsOverFoot: box("[data-race=actions]").bottom - foot.top,
        };
      })()`);
      const at = `${viewport.width}×${viewport.height} ${locale}`;
      t.ok(seen.wide <= 0, `${at}: nada mais largo que a tela`, `${seen.wide} px`);
      t.ok(seen.h1, `${at}: o nome inteiro na primeira tela`);
      t.ok(seen.leadOverActions <= 0, `${at}: a frase de apoio não encosta nas ações`, `${seen.leadOverActions} px`);
      t.ok(seen.actionsOverFoot <= 0, `${at}: as ações não encostam no pé`, `${seen.actionsOverFoot} px`);
      t.ok(seen.footGap >= 8, `${at}: no pé, "Resumo" (ou a dica) e o velocímetro não se tocam (10 px no protótipo em 320)`, `${seen.footGap} px`);
    }
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── sem deslocamento ───────────────────────────────────────────────────── */

async function noShift(page, t) {
  for (const viewport of [DESKTOP, PHONE]) {
    for (const locale of ["pt-BR", "en"]) {
      await size(page, viewport);
      await site(page, `/${locale}`, { before: COUNT_SHIFTS });
      await sleep(1500);
      await page.scroll({ to: 2700 });
      await sleep(400);
      const shift = await page.evaluate("window.__shift");
      t.equal(shift, 0, `${viewport.width} px ${locale}: carga, largada e rolagem sem deslocar nada`, (await page.evaluate("window.__shifts")).join(", "));
    }
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

export function n1RaceCases() {
  return [
    { name: "n1:corrida:largada na carga", run: launchOnLoad },
    { name: "n1:corrida:carro na primeira pintura", run: carOnFirstPaint },
    { name: "n1:corrida:largada da pose do servidor", run: launchFromFirstPaint },
    { name: "n1:corrida:sem largada rolada", run: noLaunchScrolled },
    { name: "n1:corrida:repetir largada", run: replay },
    { name: "n1:corrida:cena fixada", run: sticky },
    { name: "n1:corrida:toque sobre o carro", run: touchOverCar },
    { name: "n1:corrida:velocímetro fixo", run: steadyDial },
    { name: "n1:corrida:túnel pelo teclado", run: windByKeyboard },
    { name: "n1:corrida:desempenho", run: benchmark },
    { name: "n1:corrida:movimento reduzido", run: reduced },
    { name: "n1:corrida:sem JavaScript", run: withoutScript },
    { name: "n1:corrida:scripts que não chegam", run: lateScripts },
    { name: "n1:corrida:carro nítido", run: sharpCar },
    { name: "n1:corrida:linhas de ar paradas", run: stillAirflow },
    { name: "n1:corrida:celular", run: phone },
    { name: "n1:corrida:larguras", run: widths },
    { name: "n1:corrida:sem deslocamento", run: noShift },
  ];
}
