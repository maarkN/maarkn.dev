/**
 * Casos do Talk+ em scripts/e2e-site.mjs (change n1-redesign, grupo 6): a
 * documentação com mouse e com teclado (filtros, uma rota aberta por vez,
 * "Executar exemplo" e "Limpar resultado"), o celular sem rolagem lateral e
 * com alvos de 44 px, a introdução fixada ao lado da documentação (não em tela
 * baixa), a dobra e o sinal do telefone nos dois sentidos da rolagem, e nada
 * disso com movimento reduzido.
 *
 * O telefone dos projetos (grupo 5) é posto à mão quando ainda não existe:
 * um elemento com `data-phone-stage` dentro de `#projects`, o contrato que o
 * sinal lê.
 */
import { readFileSync } from "node:fs";
import { site } from "./e2e-chrome.mjs";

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

/** O telefone dos projetos, ou um no lugar dele. */
const PHONE = `(() => {
  const projects = document.getElementById("projects");
  if (!projects || projects.querySelector("[data-phone-stage]")) return;
  const stage = document.createElement("div");
  stage.setAttribute("data-phone-stage", "home");
  stage.style.cssText = "position:absolute;left:55%;bottom:90px;width:290px;height:560px";
  projects.appendChild(stage);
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
    return { width: document.documentElement.scrollWidth, small: small.map((el) => el.textContent.trim().slice(0, 30)) };
  })()`);
  t.equal(sizes.width, 390, "sem rolagem lateral em 390 px");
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

export function talkCases() {
  return [
    { name: "n1-talk:documentação", run: documentation },
    { name: "n1-talk:teclado", run: keyboard },
    { name: "n1-talk:celular", run: phone },
    { name: "n1-talk:introdução fixada", run: pinned },
    { name: "n1-talk:dobra e sinal", run: scrollScenes },
    { name: "n1-talk:movimento reduzido", run: reduced },
  ];
}
