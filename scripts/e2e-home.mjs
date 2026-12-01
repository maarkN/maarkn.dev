/**
 * Casos da home em scripts/e2e-site.mjs (rebrand-03-home): as oito seções sem
 * JavaScript, a descoberta do trilho, o processo, o contato, a assistente, os
 * endereços antigos e a aparência nos três temas. O que depende de largura usa
 * a do comando (`--width 390`).
 *
 * O contato passa pela action de verdade, mas nunca manda uma mensagem: o
 * envio que dá certo leva a armadilha dos robôs preenchida, que a action
 * aceita sem chamar a Resend, com ou sem RESEND_API_KEY. A assistente sem
 * OPENAI_API_KEY responde pelo simulado da rota; o limite e as falhas são
 * respostas interceptadas. Com a chave, as perguntas são de verdade: contra a
 * produção, só os casos que leem (DEPLOY.md §11).
 */
import { readFileSync } from "node:fs";
import { measureContrast } from "./e2e-holo.mjs";
import { address, arrive, axe, covered, noOverflow, ready, site, visible } from "./e2e-chrome.mjs";

const THEMES = ["dusk", "light", "dracula"];
const SECTIONS = ["about", "experience", "cases", "solve", "process", "tech", "projects", "contact"];
/** O projeto que comprova cada dor de "O que resolvo", em ordem (docs/design/site.md). */
const PROOFS = [
  "dermatology-ai-platform",
  "voip-platform",
  "agritech-field-sales-platform",
  "miami-real-estate-assistant",
  "drug-leaflet-platform",
  "go-v2-fiscal-backend",
];
/** A partir daqui o trilho fica à esquerda; abaixo, no menu da base. */
const RAIL = 1180;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const read = (locale) => JSON.parse(readFileSync(new URL(`../src/dictionaries/${locale}.json`, import.meta.url), "utf8"));
const DICT = { en: read("en"), "pt-BR": read("pt-BR") };
const $ = (selector) => `document.querySelector(${JSON.stringify(selector)})`;

/** O trilho onde ele está nesta largura: à esquerda, ou na lista do menu da base. */
const railOf = (width, locale = "en") =>
  `${width >= RAIL ? "nav" : "ul"}[aria-label="${DICT[locale].site.rail.label}"]`;
const found = (width) =>
  `[...document.querySelectorAll(${JSON.stringify(`${railOf(width)} li[data-found] a`)})].map((a) => a.getAttribute("href").split("#")[1])`;

/** Até a seção ser a lida: o topo dela passa de 40% da tela. */
async function readTo(page, id) {
  await page.evaluate(`(() => { const top = ${$(`#${id}`)}.getBoundingClientRect().top + scrollY; scrollTo({ top: top - innerHeight * 0.3, behavior: "instant" }) })()`);
  await sleep(250);
}

async function openMenu(page) {
  await page.click("nav summary");
  await page.waitFor(`${$("nav details")}.open`, "o menu da base", 3000);
}

/* ── sem JavaScript ─────────────────────────────────────────────────────── */

async function withoutScript(page, t, { width, locale }) {
  await page.call("Emulation.setScriptExecutionDisabled", { value: true });
  await page.prefer({ scheme: "dark" });
  await page.open(`/${locale}`);
  const t9 = DICT[locale].site;

  const ids = await page.evaluate(`[...document.querySelectorAll("main > section[id]")].map((s) => s.id)`);
  t.equal(ids, SECTIONS, "as oito seções, em ordem");
  t.equal(await page.evaluate(`document.querySelectorAll("h1").length`), 1, "um único h1");
  t.ok(await page.evaluate(visible("h1")), "a abertura está à vista");
  for (const id of SECTIONS) {
    const shown = await page.evaluate(
      `(() => { const s = ${$(`#${id}`)}; return s.checkVisibility() && s.querySelector("h2").checkVisibility() && s.innerText.trim().length > 60 })()`,
    );
    t.ok(shown, `${id}: título e texto à vista`);
  }
  const steps = await page.evaluate(`[...document.querySelectorAll("#process [role=tabpanel]")].filter((p) => p.checkVisibility()).length`);
  t.equal(steps, 5, "o processo: as cinco etapas à vista, uma depois da outra");
  t.equal(await page.evaluate(visible("#process [role=tab]")), false, "e as abas, que não responderiam, não aparecem");
  const groups = await page.evaluate(`[...document.querySelectorAll("#tech [role=tabpanel]")].filter((p) => p.checkVisibility()).length`);
  t.equal(groups, 6, "tecnologias: os seis grupos à vista");
  t.equal(await page.evaluate(visible("#contact form")), false, "o formulário, que não enviaria, não aparece");
  t.ok(await page.evaluate(visible(`#contact a[href="mailto:contact@maarkn.dev"]`)), "e os canais diretos estão lá");
  t.equal(await page.evaluate(visible(`button[aria-haspopup=dialog][aria-label="${t9.assistant.open}"]`)), false, "a assistente não aparece");

  /* Uma dor abre e fecha a outra, sem JavaScript. */
  await page.click("#solve details:nth-of-type(1) summary");
  await page.click("#solve details:nth-of-type(2) summary");
  t.equal(
    await page.evaluate(`[...document.querySelectorAll("#solve details")].map((d) => d.open)`),
    [false, true, false, false, false, false],
    "o que resolvo: abrir a segunda dor fecha a primeira",
  );
  t.ok(await page.evaluate(visible(`#solve details[open] a[href="/${locale}/projects/voip-platform"]`)), "e o projeto que a comprova é um link");
  t.equal(
    await page.evaluate(`[...document.querySelectorAll("#solve details")].map((d) => d.querySelector("a")?.getAttribute("href").split("/").pop())`),
    PROOFS,
    "cada dor com o seu projeto, na ordem de docs/design/site.md",
  );
  t.equal(await page.evaluate(`document.querySelectorAll("#experience ol > li").length`), 3, "experiências: as três mais recentes");

  /* As oito no trilho, ou no menu da base, e funcionam. */
  if (width >= RAIL) {
    t.equal(
      await page.evaluate(`[...document.querySelectorAll(${JSON.stringify(`${railOf(width, locale)} a`)})].filter((a) => a.checkVisibility({ opacityProperty: true })).length`),
      8,
      "o trilho mostra as oito",
    );
    await page.click(`${railOf(width, locale)} a[href="/${locale}#process"]`);
  } else {
    await page.click("nav summary");
    await page.click(`${railOf(width, locale)} a[href="/${locale}#process"]`);
  }
  await page.waitFor(`location.hash === "#process"`, "a seção pelo trilho", 4000);
  await sleep(200);
  t.ok(await page.inView("#process h2", null), "um item do trilho leva à sua seção");

  await noOverflow(page, t, "sem JavaScript");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── descoberta ─────────────────────────────────────────────────────────── */

async function discovery(page, t, { width }) {
  await site(page, "/en");
  t.equal(await page.evaluate(found(width)), [], "no início nenhuma seção foi descoberta");
  t.equal(
    await page.evaluate(`document.querySelectorAll(${JSON.stringify(`${railOf(width)} a`)}).length`),
    8,
    "e as oito estão no HTML, para o teclado e o leitor de tela",
  );

  await readTo(page, "about");
  t.equal(await page.evaluate(found(width)), [], "ao entrar em Sobre mim, a tag aparece na seção, ainda fora do trilho");
  t.equal(await page.evaluate(`${$("#about [data-tag-slot]")}.dataset.tag`), "here", "lá, à vista");
  await readTo(page, "experience");
  t.equal(await page.evaluate(found(width)), ["about"], "na seção seguinte, a anterior foi para o trilho");
  await readTo(page, "cases");
  t.equal(await page.evaluate(found(width)), ["about", "experience"], "e assim por diante");
  await readTo(page, "experience");
  if (width >= RAIL) {
    t.equal(await page.evaluate(`${$(`${railOf(width)} li[data-found] [aria-current=location]`)}?.getAttribute("href")`), "/en#experience", "voltar a uma seção descoberta a marca no trilho");
  } else {
    t.ok((await page.evaluate(`${$("nav summary")}.textContent`)).includes("Experience"), "o menu da base diz a seção atual");
    t.equal(await page.evaluate(`document.querySelectorAll("nav summary [data-found]").length`), 2, "e o progresso");
  }
  await page.scroll({ to: "top" });
  await sleep(200);
  t.equal(await page.evaluate(found(width)), ["about", "experience"], "rolar para cima não desfaz");

  /* Numa página interna, o trilho é o mesmo; dali, um item leva à home, na seção. */
  await page.open("/en/projects/remote-harness");
  await ready(page);
  t.equal(await page.evaluate(found(width)), ["about", "experience"], "o trilho persiste nas páginas internas");
  /* Não descoberta, ela não responde ao ponteiro no trilho; o teclado a alcança. */
  if (width < RAIL) await openMenu(page);
  await page.evaluate(`${$(`${railOf(width)} a[href="/en#process"]`)}.focus()`);
  await page.press("Enter");
  await arrive(page, "/en#process");
  await sleep(300);
  t.ok(await page.inView("#process h2", null), "a partir de um projeto, O processo leva à home, nessa seção");
  t.equal(await page.evaluate(found(width)), SECTIONS.slice(0, 5), "pular seções traz as que ficaram para trás");

  /* Um item ainda não descoberto, com o foco, aparece. */
  const tech = `${railOf(width)} a[href="/en#tech"]`;
  if (width < RAIL) await openMenu(page);
  await page.evaluate(`${$(tech)}.focus()`);
  await sleep(100);
  t.ok(await page.evaluate(`${$(tech)}.checkVisibility({ opacityProperty: true })`), "o foco num item não descoberto o mostra");
  t.ok((await page.evaluate(found(width))).includes("tech"), "e ele fica");

  const showAll = `${width >= RAIL ? "nav" : "details"} button`;
  await page.evaluate(`[...document.querySelectorAll(${JSON.stringify(showAll)})].find((b) => b.textContent === "Show all")?.setAttribute("data-e2e", "all")`);
  await page.click("[data-e2e=all]");
  await sleep(150);
  t.equal(await page.evaluate(found(width)), SECTIONS, "mostrar todas revela as oito");
  t.equal(await page.evaluate(`!!${$("[data-e2e=all]")}`), false, "e a opção some");

  /* Outra sessão começa do zero; rolar até o fim descobre as oito. */
  await page.evaluate(`sessionStorage.clear()`);
  await page.open("/en");
  await ready(page);
  t.equal(await page.evaluate(found(width)), [], "uma sessão nova começa do zero");
  await page.scroll({ to: "bottom" });
  await sleep(200);
  t.equal(await page.evaluate(found(width)), SECTIONS, "no fim da página, as oito estão no trilho");
  await readTo(page, "cases");
  t.equal(await page.evaluate(found(width)), SECTIONS, "depois do fim, voltar a uma seção mantém as oito");
  t.equal(page.errors, [], "nenhum erro no console");
}

/**
 * O trilho é fixo à esquerda e transparente: cada página abre espaço para ele,
 * não só a home. Com as oito à vista, nenhuma tag cobre o que a página mostra.
 */
const RAIL_OVER = (rail) => `(() => {
  const tags = [...document.querySelectorAll(${JSON.stringify(`${rail} a`)})]
    .filter((a) => a.checkVisibility({ opacityProperty: true }))
    .map((a) => a.getBoundingClientRect());
  const meets = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const content = [...document.querySelectorAll("main *")].filter(
    (el) => !el.children.length && el.textContent.trim() && el.checkVisibility({ opacityProperty: true }),
  );
  const hit = content.find((el) => tags.some((tag) => meets(tag, el.getBoundingClientRect())));
  return { tags: tags.length, hit: hit ? hit.tagName + " " + JSON.stringify(hit.textContent.trim().slice(0, 40)) + " em x=" + Math.round(hit.getBoundingClientRect().left) : null };
})()`;

async function railRoom(page, t, { width }) {
  await site(page, "/en/links");
  await page.evaluate(`[...document.querySelectorAll(${JSON.stringify(`${railOf(width)} button`)})].find((b) => b.textContent === "Show all").click()`);
  await sleep(150);
  const blog = await page.evaluate(`fetch("/en/blog").then((r) => r.text()).then((html) => html.match(/href="(\\/en\\/blog\\/[^"#?]+)"/)?.[1] ?? null)`);
  const paths = ["/en", "/en/projects", "/en/projects/remote-harness", "/en/career", "/en/career/nectar-crm", "/en/summary", "/en/blog", blog, "/en/links", "/pt-BR/projects"].filter(Boolean);
  for (const path of paths) {
    await page.open(path);
    await ready(page);
    const rail = railOf(width, path.startsWith("/pt-BR") ? "pt-BR" : "en");
    /* Rola a página toda: o que passa atrás do trilho também conta. */
    const steps = await page.evaluate(`Math.ceil(document.documentElement.scrollHeight / (innerHeight / 2))`);
    const hits = new Set();
    let tags = 0;
    for (let i = 0; i <= steps; i++) {
      await page.evaluate(`scrollTo({ top: ${i} * innerHeight / 2, behavior: "instant" })`);
      await sleep(40);
      const over = await page.evaluate(RAIL_OVER(rail));
      tags = Math.max(tags, over.tags);
      if (over.hit) hits.add(over.hit);
    }
    t.equal(tags, 8, `${path}: as oito tags à vista no trilho`);
    t.equal([...hits].slice(0, 3), [], `${path}: o trilho não cobre o conteúdo`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Os lados alternam: a forma e a tag de uma seção ficam do lado oposto da seguinte. */
async function sides(page, t) {
  await site(page, "/en");
  const sides = await page.evaluate(`${JSON.stringify(SECTIONS)}.map((id) => {
    const section = document.getElementById(id).getBoundingClientRect();
    const tag = document.querySelector("#" + id + " [data-tag-slot]").getBoundingClientRect();
    return tag.left + tag.width / 2 < section.left + section.width / 2 ? "left" : "right";
  })`);
  t.equal(sides, ["right", "left", "right", "left", "right", "left", "right", "left"], "o lado da tag alterna");
}

/* ── o processo ─────────────────────────────────────────────────────────── */

async function processSteps(page, t, { motion }) {
  const still = motion === "reduce";
  await site(page, "/en", { motion });
  const selected = `${$("#process [role=tab][aria-selected=true]")}.textContent`;
  await page.evaluate(`(() => { const top = ${$("#process [role=tablist]")}.getBoundingClientRect().top + scrollY; scrollTo({ top: top - innerHeight * 0.25, behavior: "instant" }) })()`);
  await sleep(250);
  t.equal(await page.evaluate(selected), "1I listen to the pain", "começa na primeira etapa");
  await sleep(6800);
  if (still) {
    t.equal(await page.evaluate(selected), "1I listen to the pain", "com movimento reduzido, não avança sozinho");
    return;
  }
  t.equal(await page.evaluate(selected), "2I propose paths", "avança sozinho enquanto está à vista");
  await page.click("#process [role=tab]:nth-child(4)");
  t.equal(await page.evaluate(selected), "4I build", "escolher uma etapa a mostra");
  await sleep(6800);
  t.equal(await page.evaluate(selected), "4I build", "e depois disso nada avança sozinho");
  t.ok(
    (await page.evaluate(`${$("#process [role=tabpanel][data-selected]")}.innerText`)).includes(DICT.en.site.home.process.steps[3].get),
    "a etapa mostra o que o cliente recebe",
  );
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── contato ────────────────────────────────────────────────────────────── */

async function fill(page, values) {
  for (const [name, value] of Object.entries(values)) {
    await page.click(`#contact [name=${name}]`);
    await page.evaluate(`${$(`#contact [name=${name}]`)}.select?.()`);
    await page.type(value);
  }
}

const TRAP = "e2e-never-sends";

async function contact(page, t) {
  const c = DICT.en.site.home.contact;
  await site(page, "/en#contact");
  await fill(page, { name: "A", email: "nope@", message: "hi" });
  await page.click("#contact button[type=submit]");
  await page.waitFor(`document.querySelectorAll("#contact [aria-invalid=true]").length === 3`, "os erros do servidor", 8000);
  t.equal(await page.evaluate(`document.activeElement.getAttribute("name")`), "name", "o formulário valida, e o foco vai ao primeiro campo com erro");
  const errors = await page.evaluate(`[...document.querySelectorAll("#contact [role=alert] p")].map((p) => p.textContent)`);
  t.equal(errors, [c.errors.name, c.errors.email, c.errors.message], "cada erro diz como corrigir, no seu campo");
  t.equal(await page.evaluate(`${$("#contact [name=message]")}.value`), "hi", "o que foi escrito continua");

  /* A falha do envio: a action responde erro. */
  await page.call("Fetch.enable", { patterns: [{ urlPattern: "*/en*", requestStage: "Request" }] });
  let failing = true;
  const reached = [];
  const off = page.on("Fetch.requestPaused", ({ requestId, request }) => {
    const action = Object.keys(request.headers).some((h) => h.toLowerCase() === "next-action");
    if (action && !failing) reached.push(request.postData ?? "");
    if (action && failing) void page.call("Fetch.fulfillRequest", { requestId, responseCode: 500, body: "" });
    else void page.call("Fetch.continueRequest", { requestId });
  });
  await fill(page, { name: "Ana Example", email: "ana@example.com", message: "We need an app for our clinic." });
  await page.click("#contact button[type=submit]");
  await page.waitFor(`!!${$("#contact [role=alert][data-tone=bad]")}`, "o aviso de falha", 8000);
  t.equal(await page.evaluate(`${$("#contact [name=message]")}.value`), "We need an app for our clinic.", "na falha, o texto digitado permanece");
  t.ok(await page.evaluate(`!!${$("#contact [data-tone=bad] a[href='mailto:contact@maarkn.dev']")}`), "com o e-mail como outro caminho");

  /* A armadilha dos robôs preenchida: a action responde sucesso sem chamar a
     Resend (submitContact). Contra a produção, um envio de verdade mandaria um
     e-mail a site.email. */
  failing = false;
  await page.evaluate(`${$("#contact [name=website]")}.value = ${JSON.stringify(TRAP)}`);
  await page.evaluate(`${$("#contact [data-tone=bad] button")}.setAttribute("data-e2e", "retry")`);
  await page.click("[data-e2e=retry]");
  await page.waitFor(`${$("#contact [role=status]")}?.textContent.includes(${JSON.stringify(c.sent.title)})`, "o envio", 8000);
  off();
  await page.call("Fetch.disable");
  t.ok(true, "tentar de novo envia, e o formulário confirma o envio");
  t.ok(
    reached.length === 1 && reached[0].includes(TRAP),
    "o envio chega à action com a armadilha preenchida: nenhum e-mail sai, nem contra a produção",
    `${reached.length} envio(s)`,
  );
  t.equal(await page.evaluate(`${$("#contact [name=message]")}.value`), "", "e se esvazia");

  await fill(page, { name: "Ana Example", email: "ana@example.com", message: "One more thing about the app." });
  await page.click("#contact button[type=submit]");
  await page.waitFor(`${$("#contact [role=status]")}?.textContent.startsWith("Wait ")`, "o limite", 4000);
  t.ok(true, "o limite de uma mensagem por minuto vale também aqui");
  t.equal(page.errors.filter((e) => !/500/.test(e)), [], "nenhum erro no console além da falha simulada");
}

/* ── assistente ─────────────────────────────────────────────────────────── */

async function assistant(page, t) {
  const a = DICT.en.site.assistant;
  const launcher = `button[aria-haspopup=dialog][aria-label="${a.open}"]`;
  const scripts = [];
  const offScripts = page.on("Network.requestWillBeSent", ({ request, type }) => {
    if (type === "Script") scripts.push(request.url);
  });
  await site(page, "/en/projects");
  await sleep(300);
  const before = scripts.length;
  t.equal(await page.evaluate(`!!document.querySelector("dialog[open]")`), false, "fechada, ao carregar");
  await page.click(launcher);
  await page.waitFor(`!!document.querySelector("dialog[open] form textarea")`, "o painel", 8000);
  t.ok(scripts.length > before, "o painel só é baixado ao abrir", `${scripts.length - before} script(s)`);
  offScripts();
  t.equal(await page.evaluate(address), "/en/projects", "abre sem tirar o visitante de onde está");

  /* Pergunta sugerida: a resposta vem aos poucos (o simulado da rota). */
  const suggestion = `dialog[open] ul[aria-label="${a.suggestionsLabel}"] li:nth-child(3) button`;
  await page.click(suggestion);
  await page.waitFor(`document.querySelector("dialog[open] ol li:last-child")?.innerText.length > 40`, "o começo da resposta", 8000);
  const partial = await page.evaluate(`document.querySelector("dialog[open] ol li:last-child").innerText.length`);
  await page.waitFor(`document.querySelector("dialog[open] [role=status]")?.textContent.length > 0`, "a resposta inteira", 15000);
  const whole = await page.evaluate(`document.querySelector("dialog[open] ol li:last-child").innerText.length`);
  t.ok(whole > partial, "a resposta chega aos poucos", `${partial} → ${whole}`);
  t.ok(/Go|TypeScript/.test(await page.evaluate(`document.querySelector("dialog[open] ol").innerText`)), "a assistente responde");

  /* Interromper: o que chegou fica. */
  await page.click("dialog[open] textarea");
  await page.type("Tell me about the Miami project");
  await page.press("Enter");
  await page.waitFor(`document.querySelector("dialog[open] ol li:last-child")?.innerText.length > 20`, "o começo", 8000);
  await page.evaluate(`[...document.querySelectorAll("dialog[open] form button")].find((b) => b.textContent === ${JSON.stringify(a.stop)}).setAttribute("data-e2e", "stop")`);
  await page.click("[data-e2e=stop]");
  await sleep(300);
  t.ok((await page.evaluate(`document.querySelector("dialog[open] ol li:last-child").innerText`)).includes(a.stopped), "interromper deixa o que já chegou");

  /* O limite e a falha, interceptados. */
  await page.call("Fetch.enable", { patterns: [{ urlPattern: "*/api/chat*" }] });
  let reply = { responseCode: 429, responseHeaders: [{ name: "Retry-After", value: "600" }, { name: "Content-Type", value: "application/json" }], body: Buffer.from('{"error":"rate_limited"}').toString("base64") };
  const off = page.on("Fetch.requestPaused", ({ requestId }) => void page.call("Fetch.fulfillRequest", { requestId, ...reply }));
  await page.click("dialog[open] textarea");
  await page.type("Are you available?");
  await page.press("Enter");
  await page.waitFor(`!!document.querySelector("dialog[open] [data-tone=warn]")`, "o aviso do limite", 8000);
  const limit = await page.evaluate(`document.querySelector("dialog[open] [data-tone=warn]").innerText`);
  t.ok(limit.includes(a.limit.title) && /\d\d:\d\d/.test(limit) && limit.includes("contact@maarkn.dev"), "no limite: quando voltar e o e-mail", limit.replace(/\n/g, " "));

  await page.click(`dialog[open] form button:nth-of-type(2)`); // nova conversa
  reply = { responseCode: 502, body: "" };
  await page.click("dialog[open] textarea");
  await page.type("What is your stack?");
  await page.press("Enter");
  await page.waitFor(`!!document.querySelector("dialog[open] [role=alert][data-tone=bad]")`, "o aviso de falha", 8000);
  t.ok((await page.evaluate(`document.querySelector("dialog[open] [data-tone=bad]").innerText`)).includes(a.unavailable.title), "indisponível: diz, e oferece tentar de novo");
  off();
  await page.call("Fetch.disable");

  await page.press("Escape");
  await sleep(200);
  t.equal(await page.evaluate(`!!document.querySelector("dialog[open]")`), false, "Esc fecha");
  t.equal(await page.evaluate(`document.activeElement.getAttribute("aria-label")`), a.open, "e o foco volta ao botão que a abriu");
  t.equal(page.errors.filter((e) => !/429|502/.test(e)), [], "nenhum erro no console além dos simulados");
}

/* ── endereços antigos ──────────────────────────────────────────────────── */

async function oldAddresses(page, t) {
  for (const locale of ["en", "pt-BR"]) {
    await site(page, `/${locale}/chat`);
    await page.waitFor(`!!document.querySelector("dialog[open] form textarea")`, "a assistente aberta", 8000);
    t.equal(await page.evaluate(address), `/${locale}`, `/${locale}/chat abre a home, sem o ?ask`);
    t.equal(await page.evaluate(`document.documentElement.lang`), locale, `/${locale}/chat: no idioma da rota`);
  }
  for (const id of ["about", "projects", "contact"]) {
    await page.open("/en/links"); // another document: a fragment alone does not load one
    await site(page, `/en#${id}`);
    await sleep(300);
    t.equal(await page.evaluate(covered(`#${id} h2`)), null, `/en#${id} abre a home na seção`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── janela da experiência e destinos ──────────────────────────────────── */

async function experienceAndDestinations(page, t, { width }) {
  await site(page, "/en");
  await page.click(`#experience a[href="/en/career/nectar-crm"]`);
  await page.waitFor(`!!document.querySelector("dialog[open]")`, "a janela", 8000);
  const text = await page.evaluate(`document.querySelector("dialog[open]").innerText`);
  t.ok(Object.values(DICT.en.career.chrome).every((h) => text.includes(h)), "a experiência abre em janela, com contexto, liderança, destaques e resultado");
  t.equal(await page.evaluate(address), "/en", "sem sair da home");
  await page.press("Escape");
  await sleep(200);
  t.equal(await page.evaluate(`document.activeElement.getAttribute("href")`), "/en/career/nectar-crm", "Esc fecha e devolve o foco");

  /* As dores pelo teclado: Enter abre uma, e abrir outra fecha a primeira. */
  await page.evaluate(`${$("#solve summary")}.focus()`);
  await page.press("Enter");
  await sleep(100);
  await page.press("Tab");
  await page.press("Tab");
  await page.press("Enter");
  await sleep(100);
  t.equal(
    await page.evaluate(`[...document.querySelectorAll("#solve details")].map((d) => d.open)`),
    [false, true, false, false, false, false],
    "o que resolvo pelo teclado: Enter abre, e abrir a segunda fecha a primeira",
  );

  /* Destino pelo teclado: a rota aparece como no ponteiro. */
  await page.evaluate(`${$("#about ul button")}.focus()`);
  await sleep(100);
  t.equal(await page.evaluate(`[...document.querySelectorAll("#about [data-place][data-active]")].map((g) => g.dataset.place)`), ["canada"], "o foco num destino traça a rota");
  await page.hover("#about ul li:nth-child(2) button");
  await sleep(100);
  t.equal(await page.evaluate(`[...document.querySelectorAll("#about [data-place][data-active]")].map((g) => g.dataset.place)`), ["ireland"], "o ponteiro também");
  await noOverflow(page, t, `home em ${width}`);
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── teclado virtual ────────────────────────────────────────────────────── */

/**
 * Com o teclado do celular aberto sobra pouca altura. Aqui é o navegador que
 * encolhe a janela inteira, e o menu da base e o botão da assistente sobem
 * junto: nem assim cobrem o campo em que se escreve. O Safari do iOS e o
 * Chrome do Android, por padrão, mantêm a janela e só encolhem a parte
 * visível; isso a emulação não reproduz, e se confere num aparelho.
 */
async function virtualKeyboard(page, t, { width }) {
  await page.density(1, { width, height: 420 });
  await site(page, "/en#contact");
  await sleep(300);
  for (const name of ["name", "email", "company", "message"]) {
    await page.press("Tab");
    await sleep(150);
    t.equal(await page.evaluate(`document.activeElement.getAttribute("name")`), name, `Tab chega a ${name}`);
    t.equal(await page.evaluate(covered(`#contact [name=${name}]`)), null, `${name}: nada o cobre com 420 px de altura`);
  }
  await page.click("nav summary");
  await page.waitFor(`${$("nav details")}.open`, "o menu da base", 3000);
  const panel = await page.evaluate(`(() => { const r = ${$("nav details > div")}.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)] })()`);
  t.ok(panel[0] >= 0 && panel[1] <= 420, "o menu aberto cabe na altura que sobra", panel.join(" a "));
  await page.press("Escape");
  t.equal(await page.evaluate(`[${$("nav details")}.open, document.activeElement.tagName]`), [false, "SUMMARY"], "e fecha com Esc");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── temas ──────────────────────────────────────────────────────────────── */

async function look(page, t, { theme, motion }) {
  await site(page, "/pt-BR", { theme, motion });
  await page.scroll({ to: "bottom" });
  await page.scroll({ to: "top" });
  /* Uma dor aberta, para medir também o que ela guarda. */
  await page.evaluate(`${$("#solve details")}.open = true`);
  await sleep(100);
  await axe(page, t, `${theme}, home`, { atLeast: 40 });
  /* A captura é da página inteira: o que é fixo na tela sairia do lugar, a
     projeção incluída (o contraste com ela passando é de e2e-projection.mjs). */
  const fixed = (value) =>
    page.evaluate(`for (const el of document.querySelectorAll("nav:has(> details), nav:has(> ol), div:has(> button[aria-haspopup=dialog]), [data-stage]")) el.style.visibility = "${value}"`);
  await fixed("hidden");
  await measureContrast(page, t, `${theme}, home`, "main", 40, { full: true });
  await fixed("");
  await noOverflow(page, t, `${theme}, home`);
  t.equal(page.errors, [], "nenhum erro no console");
}

export function homeCases({ width }) {
  return [
    ...["en", "pt-BR"].map((locale) => ({ name: `home:sem JavaScript:${locale}`, run: (page, t) => withoutScript(page, t, { width, locale }) })),
    { name: "home:descoberta", run: (page, t) => discovery(page, t, { width }) },
    ...(width >= RAIL ? [{ name: "home:trilho fora da home", run: (page, t) => railRoom(page, t, { width }) }] : []),
    ...(width >= 980 ? [{ name: "home:lados", run: sides }] : []),
    { name: "home:processo", run: (page, t) => processSteps(page, t, {}) },
    { name: "home:processo, movimento reduzido", run: (page, t) => processSteps(page, t, { motion: "reduce" }) },
    { name: "home:contato", run: contact },
    { name: "home:assistente", run: assistant },
    { name: "home:endereços antigos", run: oldAddresses },
    { name: "home:experiência e destinos", run: (page, t) => experienceAndDestinations(page, t, { width }) },
    ...(width < RAIL ? [{ name: "home:teclado virtual", run: (page, t) => virtualKeyboard(page, t, { width }) }] : []),
    ...THEMES.map((theme) => ({ name: `home:${theme}`, run: (page, t) => look(page, t, { theme }) })),
  ];
}
