/**
 * Casos do Talk+ em scripts/e2e-site.mjs (change n1-redesign, grupo 6): a
 * documentação com mouse e com teclado (filtros, uma rota aberta por vez,
 * "Executar exemplo" e "Limpar resultado"), o celular sem rolagem lateral e
 * com alvos de 44 px, a introdução fixada ao lado da documentação (não em tela
 * baixa), a dobra e o sinal do telefone nos dois sentidos da rolagem, e nada
 * disso com movimento reduzido. Também: a home aberta por uma âncora abaixo do
 * Talk+, ou recarregada abaixo dele, para no lugar (o HTML do servidor já tem
 * a altura da página que responde), e a documentação sem JavaScript.
 *
 * O telefone dos projetos (grupo 5) é posto à mão quando ainda não existe:
 * um palco com `data-phone-stage` dentro de `#projects`, feito como o do
 * grupo 5 (o telefone, `data-phone`, e abaixo dele a fileira das
 * ferramentas, que na tela inicial guarda o lugar sem aparecer), o contrato
 * que o sinal lê. Com a garagem de verdade, o sinal também é lido com um app
 * aberto por um clique.
 */
import { readFileSync } from "node:fs";
import { scrollStopped, site } from "./e2e-chrome.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pt = JSON.parse(readFileSync(new URL("../src/dictionaries/pt-BR.json", import.meta.url), "utf8")).site.n1.talk;

const DOC = "#talk [data-talk-doc]";
const CHIP = (n) => `${DOC} [role=group] button:nth-of-type(${n})`;
const RUN = `${DOC} details[open] button[data-js]`;
const OPEN = `[...document.querySelectorAll(${JSON.stringify(`${DOC} details[open] summary code`)})].map((c) => c.textContent)`;
const PRESSED = `[...document.querySelectorAll(${JSON.stringify(`${DOC} [role=group] button`)})].map((b) => b.getAttribute("aria-pressed"))`;

/** O topo da seção `join` px abaixo do topo da tela, sem rolagem suave; depois, uns quadros. */
const placeTalk = async (page, join) => {
  await page.evaluate(`(() => {
    document.documentElement.style.scrollBehavior = "auto";
    const s = document.getElementById("talk");
    scrollTo(0, s.getBoundingClientRect().top + scrollY - ${join});
  })()`);
  await sleep(400);
};

/** O telefone dos projetos, ou um no lugar dele: o telefone, 14 px, e a fileira de 38 px das ferramentas. */
const PHONE = `(() => {
  const projects = document.getElementById("projects");
  if (!projects || projects.querySelector("[data-phone-stage]")) return;
  const stage = document.createElement("div");
  stage.setAttribute("data-phone-stage", "home");
  stage.style.cssText = "position:absolute;left:55%;bottom:90px;width:290px;display:grid;gap:14px";
  const phone = document.createElement("div");
  phone.setAttribute("data-phone", "");
  phone.style.cssText = "height:560px";
  const tools = document.createElement("div");
  tools.style.cssText = "height:38px;display:flex;gap:8px";
  for (let i = 0; i < 2; i++) {
    const button = document.createElement("button");
    button.disabled = true;
    button.style.cssText = "visibility:hidden;width:120px";
    tools.appendChild(button);
  }
  stage.append(phone, tools);
  projects.appendChild(stage);
})()`;

/** Onde a linha do meio sai, e onde ficam o pé do telefone e o do palco, em px da tela. */
const START = `(() => {
  const d = document.querySelector("#talk [data-scene] path:nth-of-type(2)").getAttribute("d");
  const y0 = Number(d.split(" ")[1]);
  const stage = document.querySelector("#projects [data-phone-stage]");
  return {
    line: Math.round((document.getElementById("talk").getBoundingClientRect().top + y0) * 10) / 10,
    foot: Math.round((stage.getBoundingClientRect().top + stage.querySelector("[data-phone]").offsetHeight) * 10) / 10,
    stage: Math.round(stage.getBoundingClientRect().bottom * 10) / 10,
  };
})()`;

const SIGNAL = `(() => {
  const signal = document.querySelector("#talk [data-scene]");
  return {
    fold: document.querySelector(${JSON.stringify(DOC)}).style.transform,
    opacity: Number(signal.style.opacity || 0),
    live: signal.hasAttribute("data-live"),
    lines: [...signal.querySelectorAll("path")].filter((p) => p.getAttribute("d")).length,
  };
})()`;

async function documentation(page, t) {
  await site(page, "/pt-BR");
  // A documentação reta, no lugar: dobrada, ela se move no quadro seguinte à rolagem.
  await placeTalk(page, 0);
  t.equal(await page.evaluate(`document.querySelectorAll(${JSON.stringify(`${DOC} details`)}).length`), 17, "as 17 rotas estão na página");
  t.equal(await page.evaluate(PRESSED), ["false", "true", "false", "false", "false", "false"], "Ramais vem escolhido");
  await page.click(CHIP(4));
  await sleep(200);
  t.equal(await page.evaluate(PRESSED), ["false", "false", "false", "true", "false", "false"], "IA fica pressionado");
  t.equal(await page.evaluate(OPEN), ["/v1/calls/{id}/transcription"], "só a primeira rota de IA aberta");
  t.equal(
    await page.evaluate(`[...document.querySelectorAll(${JSON.stringify(`${DOC} details`)})].filter((d) => d.checkVisibility()).length`),
    3,
    "só as rotas de IA à vista",
  );
  // A rota fechada de um grupo à vista (as dos grupos escondidos estão em `[data-off]`).
  await page.click(`${DOC} div:not([data-off]) > div > details:not([open]) > summary`);
  await sleep(200);
  t.equal(await page.evaluate(OPEN), ["/v1/calls/{id}/transcript"], "abrir outra fecha a primeira");
  await page.click(RUN);
  await page.waitFor(`!!document.querySelector(${JSON.stringify(`${DOC} [data-response]`)})`, "a resposta simulada");
  t.ok(
    (await page.evaluate(`document.querySelector(${JSON.stringify(`${DOC} [data-response] p`)}).textContent`)).includes(pt.doc.mock),
    "a resposta vem marcada como simulada",
  );
  t.equal(await page.evaluate(`document.querySelector(${JSON.stringify(RUN)}).textContent.trim()`), pt.doc.clear, "o botão vira Limpar resultado");
  await page.click(RUN);
  await sleep(150);
  t.equal(await page.evaluate(`document.querySelectorAll(${JSON.stringify(`${DOC} [data-response]`)}).length`), 0, "Limpar resultado tira a resposta");
  t.equal(page.errors, [], "nenhum erro no console");
}

async function keyboard(page, t) {
  await site(page, "/pt-BR");
  await placeTalk(page, 0);
  await page.evaluate(`document.querySelector(${JSON.stringify(CHIP(3))}).focus()`);
  await page.press("Enter");
  await sleep(150);
  t.equal(await page.evaluate(PRESSED), ["false", "false", "true", "false", "false", "false"], "Enter escolhe Chamadas");
  t.equal(await page.evaluate(`document.activeElement.textContent.trim()`), "Chamadas", "o foco fica no filtro");
  // Do último filtro, o Tab chega à primeira rota, aberta; depois a "Executar exemplo" dela, depois à rota seguinte.
  await page.evaluate(`document.querySelector(${JSON.stringify(CHIP(6))}).focus()`);
  await page.press("Tab");
  t.equal(await page.evaluate(`document.activeElement.tagName`), "SUMMARY", "o Tab chega à primeira rota");
  await page.press("Tab");
  t.equal(await page.evaluate(`document.activeElement.textContent.trim()`), pt.doc.run, "e dela a Executar exemplo");
  await page.press("Tab");
  await page.press("Enter");
  await sleep(200);
  t.equal(await page.evaluate(OPEN), ["/v1/events"], "Enter abre a rota com foco e fecha a outra");
}

async function phone(page, t) {
  await page.density(2, { width: 390, height: 844 });
  await site(page, "/pt-BR");
  await placeTalk(page, 0);
  const sizes = await page.evaluate(`(() => {
    const doc = document.querySelector(${JSON.stringify(DOC)});
    const small = [...doc.querySelectorAll("button, summary, a")].filter((el) => el.checkVisibility() && el.getBoundingClientRect().height < 44);
    // Contra a largura visível: com barra de rolagem clássica (macOS com mouse), ela tem 15 px a menos que 390.
    const root = document.documentElement;
    return { width: root.scrollWidth, visible: root.clientWidth, small: small.map((el) => el.textContent.trim().slice(0, 30)) };
  })()`);
  t.ok(sizes.width === sizes.visible && sizes.visible > 370, "sem rolagem lateral em 390 px", JSON.stringify(sizes));
  t.equal(sizes.small, [], "todo controle da documentação tem 44 px de altura");
  t.equal(
    await page.evaluate(`getComputedStyle(document.querySelector("#talk [class*=intro]")).position`),
    "static",
    "no celular a introdução vem acima da documentação",
  );
  t.equal(await page.evaluate(`document.querySelector("#talk [data-scene]").checkVisibility()`), false, "no celular não há sinal");
}

async function pinned(page, t) {
  for (const [height, expected] of [
    [900, "sticky"],
    [700, "static"],
  ]) {
    await page.density(1, { width: 1440, height });
    await site(page, "/pt-BR");
    await placeTalk(page, 0);
    t.equal(
      await page.evaluate(`getComputedStyle(document.querySelector("#talk [class*=intro]")).position`),
      expected,
      `em 1440×${height} a introdução é ${expected}`,
    );
    if (expected === "sticky") {
      const top = async () => {
        await page.evaluate(`scrollBy(0, 120)`);
        await sleep(250);
        return page.evaluate(`Math.round(document.querySelector("#talk [class*=intro]").getBoundingClientRect().top)`);
      };
      const first = await top();
      const second = await top();
      t.ok(first === second && first > 0, "a introdução fica parada abaixo do topo enquanto a documentação rola", `${first} e ${second}`);
    }
  }
}

async function scrollScenes(page, t) {
  await page.density(1, { width: 1440, height: 900 });
  await site(page, "/pt-BR");
  await page.evaluate(PHONE);
  await placeTalk(page, 860);
  const entering = await page.evaluate(SIGNAL);
  t.ok(entering.fold.includes("rotateY"), "entrando, a documentação vem dobrada", entering.fold);
  t.equal(entering.lines, 3, "três linhas do telefone até a documentação");
  await placeTalk(page, 450);
  const half = await page.evaluate(SIGNAL);
  t.ok(half.live && half.opacity > 0.9, "o sinal aparece com a seção", JSON.stringify(half));
  t.ok(await page.evaluate(`!!document.querySelector("#projects ul[aria-label] > li:nth-child(2) button")`), "a garagem de verdade, com a lista dos apps");
  // A rolagem passou pela garagem e deixou o DoctorX aberto (D32).
  await page.waitFor(`document.querySelector("#projects [data-phone-stage]").dataset.app === "doctorx"`, "a rolagem deixar o DoctorX aberto na garagem", 8000);
  await sleep(300);
  const left = await page.evaluate(START);
  t.ok(Math.abs(left.line - (left.stage + 4)) <= 1, "e o sinal sai 4 px abaixo das ferramentas", JSON.stringify(left));
  // "Tela de início": o visitante toma o telefone, e a rolagem não abre mais nada.
  await page.evaluate(`document.querySelector("#projects [data-phone-stage]").lastElementChild.querySelector("button").click()`);
  await page.waitFor(`document.querySelector("#projects [data-phone-stage]").dataset.phoneStage === "home"`, "voltar à tela inicial", 4000);
  await placeTalk(page, 450);
  const home = await page.evaluate(START);
  t.ok(Math.abs(home.line - home.foot) <= 1 && home.stage - home.foot > 40, "na tela inicial, as linhas saem do pé do telefone, não do das ferramentas", JSON.stringify(home));
  await page.evaluate(`document.querySelector("#projects [data-phone-stage]").setAttribute("data-app", "dermagenix")`);
  await sleep(250);
  const app = await page.evaluate(START);
  t.ok(Math.abs(app.line - (app.stage + 4)) <= 1, "com um app aberto, elas saem 4 px abaixo das ferramentas", JSON.stringify(app));
  await page.evaluate(`document.querySelector("#projects [data-phone-stage]").removeAttribute("data-app")`);
  await sleep(250);
  t.ok(Math.abs((await page.evaluate(START)).line - home.foot) <= 1, "e voltam ao pé do telefone quando ele volta à tela inicial");
  if (await page.evaluate(`!!document.querySelector("#projects ul > li:nth-child(2) button")`)) {
    // A garagem de verdade (grupo 5): um app aberto por um clique, e o sinal lido de novo.
    await page.evaluate(`(() => {
      const top = document.getElementById("projects").getBoundingClientRect().top + scrollY;
      window.scrollTo({ top, behavior: "instant" });
    })()`);
    await sleep(700);
    await page.click("#projects ul > li:nth-child(2) button");
    await page.waitFor(`document.querySelector("#projects [data-phone-stage]").dataset.phoneStage === "app"`, "abrir um app da garagem", 8000);
    await placeTalk(page, 450);
    const real = await page.evaluate(SIGNAL);
    const opened = await page.evaluate(START);
    t.ok(real.live && real.lines === 3 && Math.abs(opened.line - (opened.stage + 4)) <= 1, "com um app aberto na garagem, o sinal sai 4 px abaixo das ferramentas", JSON.stringify({ real, opened }));
  }
  await placeTalk(page, 120);
  t.equal((await page.evaluate(SIGNAL)).fold, "", "no lugar, a documentação fica reta, sem transform");
  await placeTalk(page, 700);
  t.ok((await page.evaluate(SIGNAL)).fold.includes("rotateY"), "rolando de volta, ela se dobra de novo");
  await placeTalk(page, 2400);
  t.equal((await page.evaluate(SIGNAL)).live, false, "longe da tela, os pacotes param");
  t.equal(page.errors, [], "nenhum erro no console");
}

async function reduced(page, t) {
  await page.density(1, { width: 1440, height: 900 });
  await site(page, "/pt-BR", { motion: "reduce" });
  await page.evaluate(PHONE);
  for (const join of [860, 450]) {
    await placeTalk(page, join);
    const state = await page.evaluate(SIGNAL);
    t.equal([state.fold, state.opacity, state.live], ["", 0, false], `com movimento reduzido, sem dobra e sem sinal (topo a ${join} px)`);
  }
  t.equal(
    await page.evaluate(`document.getAnimations().filter((a) => document.getElementById("talk").contains(a.effect.target)).length`),
    0,
    "nenhuma animação no Talk+",
  );
}

/** Onde a seção da âncora para, e onde devia parar (a margem do topo, ou o fim da página). */
const LANDED = (id) => `(() => {
  const el = document.getElementById(${JSON.stringify(id)});
  const want = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) + (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
  const top = el.getBoundingClientRect().top;
  const bottom = Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight - 1;
  return { top: Math.round(top), want: Math.round(want), ok: Math.abs(top - want) <= 2 || (bottom && top >= want - 2) };
})()`;

/**
 * Endereços abaixo do Talk+: os da N1 e os antigos (spec site-home, "Endereços
 * antigos da home"). Os idiomas se alternam, para que cada um seja uma carga de
 * verdade: só trocar a âncora não carregaria a página de novo.
 */
const BELOW = ["/pt-BR#career", "/en#solve", "/pt-BR#about", "/en#tech"];

async function anchorsBelow(page, t, { width, height }) {
  await page.density(1, { width, height });
  for (const path of BELOW) {
    await site(page, path);
    await scrollStopped(page);
    const at = await page.evaluate(LANDED(path.split("#")[1]));
    t.ok(at.ok, `${path} em ${width}×${height}: a seção para sob o topo`, JSON.stringify(at));
  }
  // Recarregar abaixo do Talk+: a página volta ao mesmo ponto.
  await site(page, "/pt-BR");
  await page.evaluate(`(() => {
    document.documentElement.style.scrollBehavior = "auto";
    scrollTo(0, document.getElementById("career").getBoundingClientRect().top + scrollY - 100);
  })()`);
  await sleep(400);
  await page.reload();
  await page.waitFor(`!!document.querySelector(${JSON.stringify(`${DOC}[data-ready]`)})`, "a página responder de novo");
  await scrollStopped(page);
  const top = await page.evaluate(`Math.round(document.getElementById("career").getBoundingClientRect().top)`);
  t.ok(Math.abs(top - 100) <= 2, `recarregada em ${width}×${height}, a Trajetória fica onde estava`, `${top} px`);
  t.equal(page.errors, [], "nenhum erro no console");
}

async function withoutScript(page, t) {
  await page.call("Emulation.setScriptExecutionDisabled", { value: true });
  await page.prefer({ scheme: "dark" });
  await page.open("/pt-BR");
  const doc = await page.evaluate(`(() => {
    const doc = document.querySelector(${JSON.stringify(DOC)});
    const shown = (el) => el.checkVisibility() && el.getBoundingClientRect().height > 1;
    return {
      routes: [...doc.querySelectorAll("details")].filter(shown).length,
      titles: [...doc.querySelectorAll("h3")].filter(shown).map((h) => h.textContent),
      room: [...doc.querySelectorAll("[data-js]")].reduce((sum, el) => sum + el.getBoundingClientRect().height, 0),
      open: [...doc.querySelectorAll("details[open] summary code")].map((c) => c.textContent),
    };
  })()`);
  t.equal(doc.routes, 17, "sem JavaScript, as 17 rotas à vista");
  t.equal(doc.titles, Object.values(pt.doc.groups).map((group) => group.label), "cada grupo sob o seu título");
  t.equal(doc.room, 0, "e nenhum espaço guardado para os filtros e a Executar exemplo");
  t.equal(doc.open, ["/v1/extensions"], "a primeira rota vem aberta");
}

export function talkCases() {
  return [
    { name: "n1-talk:documentação", run: documentation },
    { name: "n1-talk:teclado", run: keyboard },
    { name: "n1-talk:celular", run: phone },
    { name: "n1-talk:introdução fixada", run: pinned },
    { name: "n1-talk:dobra e sinal", run: scrollScenes },
    { name: "n1-talk:movimento reduzido", run: reduced },
    { name: "n1-talk:âncoras abaixo 1440", run: (page, t) => anchorsBelow(page, t, { width: 1440, height: 900 }) },
    { name: "n1-talk:âncoras abaixo 390", run: (page, t) => anchorsBelow(page, t, { width: 390, height: 844 }) },
    { name: "n1-talk:sem JavaScript", run: withoutScript },
  ];
}
