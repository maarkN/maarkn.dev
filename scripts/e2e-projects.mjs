/**
 * Casos dos projetos em scripts/e2e-site.mjs (páginas do N1, change
 * n1-redesign): a lista com os destaques, as categorias e a busca, e o
 * detalhe, com e sem JavaScript, no visual único do site. O que depende de
 * largura usa a do comando.
 *
 * Sem banco (o padrão) nenhum projeto tem imagem, e a galeria não tem o que
 * abrir: `--projects-db` acrescenta o caso dela, com o site servido por um
 * Postgres em que scripts/e2e-projects-fixtures.mjs deu imagens a um projeto
 * (E2E_GALLERY troca o projeto; o padrão é remote-harness).
 */
import { readFileSync } from "node:fs";
import { axe, covered, site, visible } from "./e2e-chrome.mjs";
import { measureContrast } from "./e2e-holo.mjs";

const BASE = process.env.E2E_BASE ?? "http://localhost:5050";
const GALLERY = process.env.E2E_GALLERY ?? "remote-harness";
/** HIGHLIGHT_MS de src/components/n1/pages/projects/highlights.tsx. */
const HIGHLIGHT_MS = 7000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const js = JSON.stringify;
const $ = (selector) => `document.querySelector(${js(selector)})`;
const address = `location.pathname + location.search + location.hash`;
const text = (selector) => `(${$(selector)}?.textContent ?? "").replace(/\\s+/g, " ").trim()`;
const cards = `[...document.querySelectorAll("main ul[class*=grid] h2")].map((h) => h.textContent.trim())`;
const DICT = JSON.parse(readFileSync(new URL("../src/dictionaries/en.json", import.meta.url), "utf8")).site.n1.pages;
const CAROUSEL = "section[aria-roledescription=carousel]";
const shown = text(`${CAROUSEL} [role=group]:not([hidden]) h2`);
const rotation = `${CAROUSEL} [data-rotation]`;
const picks = `${CAROUSEL} ul button`;
/** O que um leitor de tela lê sozinho nos destaques: toda região viva que fala. */
const read = `[...document.querySelectorAll("${CAROUSEL} :is([aria-live=polite], [aria-live=assertive], [role=status], [role=alert])")].map((el) => el.textContent.trim()).join(" | ")`;
/** O aviso ao pé da tela (`NoticeOutlet`), onde copiar diz que copiou. */
const notice = `document.querySelector("[role=status] > p")`;

/** Uma navegação sem recarregar: o endereço muda e a nova página responde. */
async function arrive(page, path) {
  await page.waitFor(`${address} === ${js(path)}`, `chegar a ${path}`, 8000);
  await sleep(250);
  const fading = `document.getAnimations().some((a) => a.effect?.pseudoElement?.startsWith("::view-transition"))`;
  for (let quiet = 0, i = 0; quiet < 3; i++) {
    if (i > 80) throw new Error(`esperei 5s pela transição de ${path}`);
    quiet = (await page.evaluate(fading)) ? 0 : quiet + 1;
    await sleep(60);
  }
}

/** Busca pelo campo da lista, como quem digita e aperta Enter. */
async function searchFor(page, query) {
  await page.evaluate(`(() => { const input = ${$("form[role=search] input[name=q]")}; input.focus(); input.select(); })()`);
  await page.type(query);
  await page.press("Enter");
}

/* ── a lista e cada detalhe ──────────────────────────────────────────────── */

/**
 * Cada projeto da lista, no idioma da rota, venha o texto do banco ou da
 * semente: nenhum campo vazio, e o que só existe no outro idioma diz em qual.
 */
async function walk(page, t, locale) {
  await page.open(`/${locale}/projects`);
  t.equal(await page.evaluate(`document.documentElement.lang`), locale, "idioma do documento");
  const links = await page.evaluate(
    `[...new Set([...document.querySelectorAll("main ul[class*=grid] a[href]")].map((a) => a.getAttribute("href")))]`,
  );
  t.ok(links.length > 0 && links.every((href) => href.startsWith(`/${locale}/projects/`)), "a lista tem projetos", `${links.length}`);

  for (const href of links) {
    await page.open(href);
    const found = await page.evaluate(`(() => {
      const article = document.querySelector("main article");
      const text = (el) => (el ? el.textContent.trim() : null);
      const marked = [...article.querySelectorAll("[lang]")].map((el) => el.lang);
      return {
        h1: [...document.querySelectorAll("h1")].map(text),
        trail: article.querySelectorAll("nav li").length,
        lead: text(article.querySelector("h1 + p")),
        what: text(article.querySelector("section[aria-labelledby=what] p")),
        role: text(article.querySelector("section[aria-labelledby=role] p")),
        delivered: article.querySelectorAll("section[aria-labelledby=delivered] li").length,
        questions: article.querySelectorAll("dl[class*=questions] dd").length,
        facts: article.querySelectorAll("aside dl dd").length,
        empty: [...article.querySelectorAll("p, h2, h3, li, dt, dd, figcaption")].filter((el) => !text(el) && !el.querySelector("img")).length,
        description: document.querySelector('meta[name="description"]')?.content ?? null,
        gallery: article.querySelector("section[aria-labelledby=gallery]")?.querySelectorAll("img").length ?? null,
        showroom: !!article.querySelector("[data-showroom][aria-hidden=true] [class*=plate]"),
        withoutAlt: article.querySelectorAll("img:not([alt])").length,
        /* Um ícone com alt vazio só vale ao lado do nome que ele acompanha. */
        bareIcons: [...article.querySelectorAll("img[alt='']")].filter((img) => !img.closest("[aria-hidden=true]") && !img.closest("article")?.querySelector("h2, h3")?.textContent.trim()).length,
        sameLang: marked.filter((lang) => lang === "${locale}").length,
      };
    })()`);
    const name = href.split("/").pop();
    t.equal(found.h1.length, 1, `${name}: um único h1`);
    t.equal(found.trail, 3, `${name}: o caminho de volta`);
    t.ok(found.lead && found.what && found.role && found.delivered > 0, `${name}: resumo, o que é, função e entregas`);
    t.ok(found.questions >= 3 && found.facts >= 4, `${name}: perguntas rápidas e ficha técnica`);
    t.equal(found.empty, 0, `${name}: nenhum campo vazio`);
    t.equal(found.description, found.lead, `${name}: a metadata traz o resumo`);
    t.ok(found.gallery === null ? found.showroom : found.gallery > 0, `${name}: sem imagens, o ícone ou o monograma em destaque, e nenhuma galeria`);
    t.equal(found.withoutAlt, 0, `${name}: toda imagem tem texto alternativo`);
    t.equal(found.bareIcons, 0, `${name}: o ícone sem texto vem com o nome ao lado`);
    t.equal(found.sameLang, 0, `${name}: só marca o idioma do que está em outro`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/**
 * Categoria e busca no endereço, sem tirar a página do lugar nem o foco do
 * campo (verificação 16). Quantos são vem da própria página (o número de
 * "All" e o da categoria), não da semente: um projeto a mais no banco, como o
 * da fixture de scripts/a11y-fixtures.mjs, não quebra o caso.
 */
async function filterAndSearch(page, t) {
  await site(page, "/en/projects");
  const chip = 'nav[aria-label=Categories] a[href="/en/projects?cat=ai"]';
  const count = (selector) => `Number(${$(`${selector} [class*=count]`)}?.textContent)`;
  const total = await page.evaluate(count('nav[aria-label=Categories] a[href="/en/projects"]'));
  const ai = await page.evaluate(count(chip));
  t.ok(total >= 19 && ai >= 5, "a semente inteira, ao menos", `${total} no total, ${ai} de IA`);
  t.equal((await page.evaluate(cards)).length, total, "a lista tem todos");

  await page.evaluate(`${$(chip)}.scrollIntoView({ block: "center", behavior: "instant" })`);
  const before = (await page.scrollState(null)).top;
  await page.click(chip);
  await arrive(page, "/en/projects?cat=ai");
  t.equal(await page.evaluate(`${$(chip)}.getAttribute("aria-current")`), "page", "a categoria fica marcada");
  t.equal((await page.evaluate(cards)).length, ai, "e mostra os dela");
  t.equal(await page.evaluate(text("main p[role=status]")), `${ai} of ${total} projects`, "e a contagem diz quantos");
  t.ok(Math.abs((await page.scrollState(null)).top - before) <= 2, "sem sair do lugar");

  await page.click('nav[aria-label=Categories] a[href="/en/projects"]');
  await arrive(page, "/en/projects");
  await searchFor(page, "flutter");
  await arrive(page, "/en/projects?q=flutter");
  t.equal((await page.evaluate(cards)).sort(), ["CollectPrime", "DoctorX", "Sevencred"], "a busca por tecnologia filtra os projetos");
  t.equal(await page.evaluate(`document.activeElement.name`), "q", "e o foco continua no campo");

  await searchFor(page, "Cidadao");
  await arrive(page, "/en/projects?q=Cidadao");
  t.equal(await page.evaluate(cards), ["Canal Cidadão"], "sem acento e em maiúsculas");

  await searchFor(page, "kafka");
  await arrive(page, "/en/projects?q=kafka");
  t.equal(await page.evaluate(cards), [], "nada encontrado");
  t.equal(await page.evaluate(text("main [class*=empty] p")), "Nothing here matches “kafka”.", "e a lista diz isso");
  await page.click("main [class*=empty] a");
  await arrive(page, "/en/projects");
  t.equal((await page.evaluate(cards)).length, total, "limpar os filtros traz todos");
  t.equal(await page.evaluate(`${$("form[role=search] input[name=q]")}.value`), "", "e esvazia o campo");

  await page.click('nav[aria-label=Categories] a[href="/en/projects?cat=own"]');
  await arrive(page, "/en/projects?cat=own");
  await searchFor(page, "go");
  await arrive(page, "/en/projects?cat=own&q=go");
  t.equal(await page.evaluate(cards), ["cloudscraper-go", "Remote Harness"], "a busca fica dentro da categoria, pelo nome antes da tecnologia");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** O mesmo, com o JavaScript desligado: o formulário e os links é que levam. */
async function withoutScript(page, t) {
  await page.call("Emulation.setScriptExecutionDisabled", { value: true });
  await page.open("/en/projects?cat=ai");
  t.equal((await page.evaluate(cards)).length, 5, "a categoria vem do servidor");
  t.ok(await page.evaluate(visible("[aria-roledescription=highlight]:not([hidden]) a[href]")), "o primeiro destaque, com o link");
  t.ok(!(await page.evaluate(visible(picks))), "a escolha dos destaques não é botão: cada um é o link do projeto");
  t.ok(await page.evaluate(visible(`${CAROUSEL} ul a[href^="/en/projects/"]`)), "e o link aparece");
  t.ok(!(await page.evaluate(visible(rotation))), "nem a pausa");

  await page.evaluate(`(() => { const form = ${$("form[role=search]")}; form.q.value = "dermagenix"; form.submit(); })()`);
  await page.waitFor(`location.search === "?cat=ai&q=dermagenix" && document.readyState === "complete"`, "o formulário enviado", 8000);
  t.equal(await page.evaluate(cards), ["Dermagenix"], "a busca funciona pelo formulário, com a categoria");

  await page.open("/en/projects/remote-harness");
  t.ok(!(await page.evaluate(visible("main button"))), "no detalhe, copiar o link não aparece");
  t.ok(await page.evaluate(visible('main a[href="https://remoteharness.app"]')), "e abrir o site é um link");
}

/**
 * Os destaques passam sozinhos, param na pausa até retomar e são escolhidos
 * pelo teclado (verificação 92). Eles só passam à vista e sem o ponteiro em
 * cima: a página rola até eles e o ponteiro fica fora.
 */
async function highlights(page, t) {
  const h = DICT.projects.highlights;
  await site(page, "/en/projects", { motion: "no-preference" });
  await page.evaluate(`${$(CAROUSEL)}.scrollIntoView({ block: "center", behavior: "instant" })`);
  await sleep(300);
  const away = await page.evaluate(`(() => { const r = ${$(CAROUSEL)}.getBoundingClientRect(); return { x: innerWidth - 4, y: r.bottom < innerHeight - 8 ? innerHeight - 4 : Math.max(4, r.top - 4) }; })()`);
  await page.hover(away);
  const first = await page.evaluate(shown);
  await page.waitFor(`${shown} !== ${js(first)}`, "o destaque seguinte", HIGHLIGHT_MS + 4000).catch(() => {});
  t.ok((await page.evaluate(shown)) !== first, "passam sozinhos", first);
  t.equal(await page.evaluate(read), "", "e o que passa sozinho não é lido");

  await page.click(rotation);
  await page.hover(away);
  t.equal(await page.evaluate(text(rotation)), h.play, "a pausa vira retomar");
  const paused = await page.evaluate(shown);
  await sleep(HIGHLIGHT_MS + 1500);
  t.equal(await page.evaluate(shown), paused, "pausados, não passam");

  await page.click(rotation);
  await page.hover(away);
  await page.waitFor(`${shown} !== ${js(paused)}`, "o destaque seguinte", HIGHLIGHT_MS + 4000).catch(() => {});
  t.ok((await page.evaluate(shown)) !== paused, "retomados, voltam a passar");

  await page.evaluate(`document.querySelectorAll(${js(picks)})[2].focus()`);
  await page.press("Enter");
  await sleep(150);
  const third = await page.evaluate(`document.querySelectorAll(${js(picks)})[2].querySelector("[class*=pickName]").textContent`);
  t.equal(await page.evaluate(shown), third, "Enter escolhe um destaque");
  t.equal(
    await page.evaluate(`[...document.querySelectorAll(${js(picks)})].map((b) => b.getAttribute("aria-pressed"))`),
    ["false", "false", "true", "false", "false"],
    "e ele fica marcado",
  );
  t.equal(await page.evaluate(read), `${third}, highlight 3 of 5`, "e a escolha é lida, com os destaques ligados");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Com movimento reduzido, os destaques não passam sozinhos e nada anima (verificação 92). */
async function highlightsStill(page, t) {
  await site(page, "/en/projects", { motion: "reduce" });
  await page.evaluate(`${$(CAROUSEL)}.scrollIntoView({ block: "center", behavior: "instant" })`);
  await page.hover({ x: 2, y: (await page.evaluate(`innerHeight`)) - 2 });
  const first = await page.evaluate(shown);
  t.equal(await page.evaluate(`!!${$(`${CAROUSEL} [data-running]`)}`), false, "com movimento reduzido, a linha do tempo não corre");
  await sleep(HIGHLIGHT_MS + 1500);
  t.equal(await page.evaluate(shown), first, "e os destaques não passam sozinhos");
  t.equal(
    await page.evaluate(`document.getAnimations().filter((a) => a.playState === "running" && document.querySelector("main").contains(a.effect?.target)).length`),
    0,
    "nada anima na lista",
  );
  await page.click(`${CAROUSEL} ul li:nth-child(4) button`);
  const fourth = await page.evaluate(`${$(`${CAROUSEL} ul li:nth-child(4) [class*=pickName]`)}.textContent`);
  t.equal(await page.evaluate(shown), fourth, "escolher continua funcionando");
  t.equal(await page.evaluate(read), `${fourth}, highlight 4 of 5`, "e a escolha é lida uma vez");
}

/**
 * Da lista ao detalhe (verificação 17): o foco no título, o caminho, copiar o
 * link; recusada a área de transferência, o aviso traz o endereço para copiar
 * à mão.
 */
async function detail(page, t) {
  const words = DICT.project.actions;
  await site(page, "/en/projects", {
    before: `Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      writeText: async (value) => { if (sessionStorage.getItem("refuse")) throw new Error("denied"); window.__copied = value; },
    } });
    const exec = document.execCommand.bind(document);
    document.execCommand = (command, ...rest) => (command === "copy" && sessionStorage.getItem("refuse") ? false : exec(command, ...rest));`,
  });
  await page.click('main ul[class*=grid] a[href="/en/projects/remote-harness"]');
  await arrive(page, "/en/projects/remote-harness");
  await page.waitFor(`document.activeElement.tagName === "H1"`, "o foco no título", 5000);
  t.equal(await page.evaluate(`document.activeElement.textContent`), "Remote Harness", "o detalhe abre com o foco no título");
  t.equal(await page.evaluate(`scrollY`), 0, "no topo");
  t.equal(await page.evaluate(covered("main nav")), null, "com o caminho à vista");

  const copy = "main article [role=group] > button";
  await page.click(copy);
  await page.waitFor(`${notice}?.textContent === ${js(words.copied)}`, "a confirmação", 3000).catch(() => {});
  t.equal(await page.evaluate(`window.__copied`), `${BASE}/en/projects/remote-harness`, "copia o endereço");
  t.equal(await page.evaluate(`${notice}?.textContent`), words.copied, "e confirma");

  await page.evaluate(`sessionStorage.setItem("refuse", "1")`);
  await page.click(copy);
  await page.waitFor(`!!${$("[role=status] > p[data-value]")}`, "o aviso com o endereço", 3000).catch(() => {});
  t.equal(
    await page.evaluate(`(() => { const held = ${$("[role=status] > p[data-value]")}; return held && [held.textContent, held.tabIndex]; })()`),
    [`${BASE}/en/projects/remote-harness`, 0],
    "recusada a cópia, o aviso traz o endereço, ao alcance do Tab, para copiar à mão",
  );

  await page.click('main nav a[href="/en/projects?cat=mobile"]');
  await arrive(page, "/en/projects?cat=mobile");
  t.ok((await page.evaluate(cards)).includes("Remote Harness"), "o caminho leva à categoria");
  t.equal(page.errors, [], "nenhum erro no console");
}

/**
 * Um endereço que não é projeto: 404, e o caminho para a lista. O HTML de um
 * `notFound()` é o invólucro de erro do Next (o mesmo de /blog e /career): o
 * que a página diz é desenhado no navegador.
 */
async function missing(page, t) {
  for (const locale of ["en", "pt-BR"]) {
    const lost = JSON.parse(readFileSync(new URL(`../src/dictionaries/${locale}.json`, import.meta.url), "utf8")).site.n1.notFound;
    const path = `/${locale}/projects/no-such-project`;
    t.equal((await fetch(`${BASE}${path}`)).status, 404, `${locale}: responde 404`);
    await page.call("Page.navigate", { url: `${BASE}${path}` });
    await page.waitFor(`document.querySelector("main h1")?.textContent === ${js(lost.title)}`, "o título", 8000).catch(() => {});
    t.equal(await page.evaluate(text("main h1")), lost.title, `${locale}: diz que saiu da pista`);
    t.ok((await page.evaluate(`document.querySelector("main").textContent`)).includes(lost.project.text), `${locale}: e que o endereço não é um projeto`);
    t.ok(await page.evaluate(visible(`main a[href="/${locale}/projects"]`)), `${locale}: e oferece a lista`);
    t.equal(await page.evaluate(`document.querySelectorAll("h1").length`), 1, `${locale}: com um único h1`);
  }
}

/** A galeria abre ampliada, inteira, e as setas a percorrem (verificação 18). */
async function gallery(page, t) {
  await site(page, `/en/projects/${GALLERY}`);
  const screens = await page.evaluate(`document.querySelectorAll("section[aria-labelledby=gallery] h3 a").length`);
  t.ok(screens >= 2, "o projeto tem galeria", `${screens}`);
  const second = "section[aria-labelledby=gallery] li:nth-child(2) h3 a";
  const thumb = await page.evaluate(`(({ width, height }) => [width, height])(${$("section[aria-labelledby=gallery] li:nth-child(2) img")}.getBoundingClientRect())`);
  await page.click(second);
  await page.waitFor(`!!${$("dialog[open] img")} && ${$("dialog[open] img")}.complete`, "a imagem ampliada", 5000);
  const position = text("dialog[open] figcaption [aria-live]");
  t.equal(await page.evaluate(position), `2 of ${screens}`, "abre na imagem escolhida");
  /* A janela tem uma caixa só para todas as imagens (16/10, 3/4 no celular),
     e cada uma vai inteira dentro dela (`contain`, no centro): o que se mede
     é o retângulo desenhado, não a caixa do <img>. Ampliada: um lado ao menos
     do tamanho que tinha na galeria, onde a miniatura corta (`cover`). */
  const whole = await page.evaluate(`(() => {
    const img = ${$("dialog[open] img")};
    const box = img.getBoundingClientRect();
    const style = getComputedStyle(img);
    const scale = Math.min(box.width / img.naturalWidth, box.height / img.naturalHeight);
    const [w, h] = [img.naturalWidth * scale, img.naturalHeight * scale];
    const drawn = { left: box.left + (box.width - w) / 2, top: box.top + (box.height - h) / 2, width: w, height: h };
    const stage = img.parentElement.getBoundingClientRect();
    const within = (r, b) => r.left >= b.left - 0.5 && r.top >= b.top - 0.5 && r.left + r.width <= b.right + 0.5 && r.top + r.height <= b.bottom + 0.5;
    return {
      fit: style.objectFit, position: style.objectPosition,
      natural: [img.naturalWidth, img.naturalHeight], drawn: [Math.round(w), Math.round(h)], stage: [Math.round(stage.width), Math.round(stage.height)],
      inStage: within(drawn, stage), inWindow: within(stage, { left: 0, top: 0, right: innerWidth, bottom: innerHeight }),
    };
  })()`);
  t.ok(
    whole.fit === "contain" &&
      whole.position === "50% 50%" &&
      whole.inStage &&
      whole.inWindow &&
      (whole.drawn[0] >= thumb[0] - 1 || whole.drawn[1] >= thumb[1] - 1),
    "ampliada, sem corte, dentro da tela",
    JSON.stringify({ ...whole, thumb: thumb.map(Math.round) }),
  );
  await page.press("ArrowRight");
  t.equal(await page.evaluate(position), `3 of ${screens}`, "→ vai à seguinte");
  await page.press("ArrowLeft");
  await page.press("ArrowLeft");
  t.equal(await page.evaluate(position), `1 of ${screens}`, "← volta");
  await page.press("ArrowLeft");
  t.equal(await page.evaluate(position), `${screens} of ${screens}`, "e dá a volta");
  await page.press("Escape");
  await page.waitFor(`!${$("dialog[open]")}`, "a janela fechar", 3000);
  t.equal(await page.evaluate(`document.activeElement === ${$(second)}`), true, "Esc fecha e devolve o foco");
  await page.click("main figure[class*=screen] > a");
  await page.waitFor(`!!${$("dialog[open]")}`, "a janela", 3000);
  t.equal(await page.evaluate(position), `1 of ${screens}`, "a tela do topo abre a primeira");
  t.equal(page.errors, [], "nenhum erro no console");

  /* Sem JavaScript, cada tela é o link da imagem: abre-a inteira. */
  await page.call("Emulation.setScriptExecutionDisabled", { value: true });
  await page.open(`/en/projects/${GALLERY}`);
  const href = await page.evaluate(`${$(second)}.getAttribute("href")`);
  await page.evaluate(`${$(second)}.click()`);
  await page.waitFor(`location.pathname === ${js(href)} && document.readyState === "complete"`, "a imagem", 8000).catch(() => {});
  t.equal(await page.evaluate(`[location.pathname, document.contentType.startsWith("image/")]`), [href, true], "sem JavaScript, a tela abre a imagem");
}

/**
 * Os ícones e monogramas das placas são decoração (`aria-hidden`, o nome está
 * sempre ao lado), desenhados sobre a placa tingida com as cores do projeto,
 * que o backoffice aceita claras: `measureContrast` não os mede (o ícone sem
 * `lucide`, o monograma com `data-contrast-skip`). Os ícones dos botões, sim.
 */
export const PLATE_DECORATION = `
  for (const svg of document.querySelectorAll("main [class*=plate] svg.lucide")) {
    if (svg.closest("[aria-hidden=true]")) svg.classList.remove("lucide");
  }
  for (const mark of document.querySelectorAll("main [class*=plate][aria-hidden=true] [class*=monogram]")) {
    mark.dataset.contrastSkip = "";
  }`;

/**
 * axe, contraste contra os pixels de trás e nenhuma rolagem horizontal, na
 * lista e em detalhes de cada situação, no visual único do site. As placas,
 * decoração, ficam de fora do contraste (`PLATE_DECORATION`).
 */
async function look(page, t, { width }) {
  for (const path of ["/en/projects", "/pt-BR/projects?q=kafka", "/en/projects/remote-harness", "/pt-BR/projects/voip-platform"]) {
    const label = path;
    await site(page, path, { motion: "reduce" });
    await page.hover({ x: 2, y: 2 });
    await sleep(200);
    await axe(page, t, label);
    const [content, box] = await page.evaluate(`[document.documentElement.scrollWidth, document.documentElement.clientWidth]`);
    t.ok(content <= box, `${label}: sem rolagem horizontal em ${width} px`, `${content}px em ${box}`);
    await page.evaluate(`(() => {
      ${PLATE_DECORATION}
      for (const el of document.querySelectorAll("body *")) {
        if (!el.closest("main") && ["fixed", "sticky"].includes(getComputedStyle(el).position)) el.style.visibility = "hidden";
      }
    })()`);
    await measureContrast(page, t, label, "main", 10, { full: true });
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

export function projectCases({ width, db = false }) {
  return [
    ...["en", "pt-BR"].map((locale) => ({ name: `projects:${locale}`, run: (page, t) => walk(page, t, locale) })),
    { name: "projects:filtro e busca", run: filterAndSearch },
    { name: "projects:sem JavaScript", run: withoutScript },
    { name: "projects:destaques", run: highlights },
    { name: "projects:destaques parados", run: highlightsStill },
    { name: "projects:detalhe", run: detail },
    { name: "projects:404", run: missing },
    { name: "projects:aparência", run: (page, t) => look(page, t, { width }) },
    ...(db ? [{ name: "projects:galeria", run: gallery }] : []),
  ];
}
