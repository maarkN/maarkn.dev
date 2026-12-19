/**
 * Casos da estrutura do site em scripts/e2e-site.mjs, no visual N1 (change
 * n1-redesign): o topo e o menu do celular, o rodapé, a busca, o idioma, a
 * Versão CLI no endereço dela e a passagem de uma página a outra.
 *
 * O site tem um visual só (D1): não há tema para escolher nem para esperar. Os
 * três temas ficam no backoffice (`--admin`); as paletas, na Versão CLI
 * (`cli:axe`, `theme:`). O que depende de largura usa a do comando
 * (`--width 390`): abaixo de 1031 px as seções, a busca e as páginas vão para
 * o menu do celular.
 *
 * `site()` e `ready()` são de todos os grupos: abrem uma página do site e
 * esperam o chrome do N1 responder (`data-ready` no topo e no rodapé, que só
 * vem com a hidratação).
 */
import { readFileSync } from "node:fs";
import { axeSource, measureContrast } from "./e2e-holo.mjs";

/** Daqui para cima as seções e a busca ficam no topo; abaixo, no menu do celular (chrome.module.css). */
const WIDE = 1031;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
const read = (locale) => JSON.parse(readFileSync(new URL(`../src/dictionaries/${locale}.json`, import.meta.url), "utf8"));
const DICT = { en: read("en"), "pt-BR": read("pt-BR") };
const words = (locale) => DICT[locale].site;

/** À vista: na árvore, sem `visibility: hidden` (o que só responde com JavaScript espera assim) e com largura. */
export const visible = (selector) =>
  `[...document.querySelectorAll(${JSON.stringify(selector)})].some((el) => el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().width > 0)`;
export const address = `location.pathname + location.search + location.hash`;
const focused = `(() => { const el = document.activeElement; return el === document.body ? "BODY" : el.tagName + ": " + (el.getAttribute("aria-label") || el.textContent.trim()).slice(0, 80) })()`;
/** O foco está na seção, ou no título que ela marca para recebê-lo (`data-arrival`, arrival.ts). */
const focusIn = (id) => `(() => { const el = document.activeElement; return el.id === ${JSON.stringify(id)} || el.closest("section")?.id === ${JSON.stringify(id)} })()`;

/**
 * O que cobre o elemento (o topo, o botão do Rádio, uma janela), ou por que
 * não se vê; `null` quando o começo da primeira linha está à vista.
 */
export const covered = (selector) => `(() => {
  const el = ${$(selector)};
  if (!el) return "não existe";
  const r = el.getBoundingClientRect();
  for (const y of [r.top + 1, r.top + 10]) {
    if (y < 0 || y > innerHeight) return "fora da tela: " + Math.round(r.top);
    const hit = document.elementFromPoint(r.left + 4, y);
    if (hit !== el && !el.contains(hit)) return "em " + Math.round(y) + " px: " + (hit?.tagName + " " + hit?.className);
  }
  return null;
})()`;

/** O chrome do N1 hidratado: o topo e o rodapé se marcam `data-ready` (chrome/hydrated.ts). */
const READY = `(() => {
  const top = document.querySelector("header[data-ready]");
  const foot = document.querySelector("footer[data-ready]");
  return !!top && !!foot && Object.keys(top).some((key) => key.startsWith("__react"));
})()`;

/** A Versão CLI não refaz o boot a cada caso. */
const BOOTED = `try { sessionStorage.setItem("maarkn-booted", "1") } catch {}`;

/**
 * Abre uma página do site e espera o chrome responder. `motion` é o que o
 * sistema pede (`reduce`); `before` roda antes de qualquer script da página.
 */
export async function site(page, path, { motion, before = "" } = {}) {
  await page.prefer({ scheme: "dark", motion });
  await page.beforeLoad(BOOTED + before);
  await page.open(path);
  await ready(page);
}

export async function ready(page) {
  await page.waitFor(READY, "o chrome do N1 responder");
  await sleep(120);
}

/** Uma navegação sem recarregar: o endereço muda e a nova página responde. */
export async function arrive(page, path, label = path) {
  await page.waitFor(`${address} === ${JSON.stringify(path)}`, `chegar a ${label}`, 8000);
  await sleep(250);
  /* Enquanto uma transição dura, quem recebe o ponteiro é ela; com a máquina
     ocupada, uma página às vezes chega em duas. */
  const fading = `document.getAnimations().some((a) => a.effect?.pseudoElement?.startsWith("::view-transition"))`;
  for (let quiet = 0, i = 0; quiet < 3; i++) {
    if (i > 80) throw new Error(`esperei 5s por: a transição de ${label} terminar`);
    quiet = (await page.evaluate(fading)) ? 0 : quiet + 1;
    await sleep(60);
  }
}

/** Abre o menu do celular (abaixo de 1031 px) e espera a lista aparecer. */
async function openMenu(page) {
  await page.click("header button[aria-controls]");
  await page.waitFor(`${$("header button[aria-controls]")}.getAttribute("aria-expanded") === "true" && ${visible("header nav a")}`, "o menu do celular", 3000);
  await sleep(150);
}

/**
 * Uma página do site pelo caminho de quem está nela: o rodapé, ou o menu do
 * celular. A home é a marca, no topo, em qualquer largura.
 */
async function goTo(page, path, width) {
  if (/^\/[\w-]+$/.test(path)) {
    await page.click(`header a[href="${path}"][aria-label]:not([hreflang])`);
  } else if (width < WIDE) {
    await openMenu(page);
    await page.click(`header nav ul a[href="${path}"]`);
  } else {
    await page.click(`footer a[href="${path}"]`);
  }
}

/** O botão de busca à vista: o do topo, ou o do menu do celular. */
async function searchButton(page, width) {
  if (width >= WIDE) return "header button[aria-keyshortcuts]";
  await openMenu(page);
  /* No menu, a busca é o botão com o nome escrito (o do topo tem só o ícone). */
  const name = JSON.stringify(words(await page.evaluate("document.documentElement.lang")).search.open);
  await page.evaluate(`[...document.querySelectorAll("header nav button")].find((b) => b.checkVisibility() && b.textContent.trim() === ${name})?.setAttribute("data-e2e", "menu-search")`);
  return "[data-e2e=menu-search]";
}

async function openSearch(page, text) {
  await page.press("k", { ctrl: true });
  await page.waitFor(`!!${$("dialog[open] [role=option]")}`, "a busca", 8000);
  if (!text) return;
  await page.type(text);
  await page.waitFor(`${$("dialog[open] input")}.value === ${JSON.stringify(text)}`, "o texto digitado", 3000);
  await sleep(60);
}

const results = `[...document.querySelectorAll("dialog[open] [role=option]")].map((el) => el.dataset.result)`;

/** A rolagem suave parou: a posição não muda em três leituras seguidas. */
export async function scrollStopped(page) {
  await sleep(300);
  for (let last = -1, still = 0, i = 0; still < 3 && i < 60; i++) {
    const y = await page.evaluate(`scrollY`);
    still = y === last ? still + 1 : 0;
    last = y;
    await sleep(120);
  }
}

/** axe com todas as regras, alvo de toque incluído. */
export async function axe(page, t, label, { atLeast = 10 } = {}) {
  await page.evaluate(`${axeSource()}; 0`);
  const found = await page.evaluate(`axe.run(document, { rules: { "target-size": { enabled: true } } }).then((r) => ({
    violations: r.violations.map((v) => v.id + ": " + v.nodes.map((n) => n.target.join(" ")).slice(0, 4).join(" | ")),
    contrast: (r.passes.find((p) => p.id === "color-contrast")?.nodes.length ?? 0)
      + (r.incomplete.find((p) => p.id === "color-contrast")?.nodes.length ?? 0),
  }))`);
  t.equal(found.violations, [], `axe, ${label}: nenhuma violação`);
  t.ok(found.contrast >= atLeast, `axe, ${label}: olhou o contraste`, `${found.contrast}`);
}

export async function noOverflow(page, t, label) {
  const [content, box] = await page.evaluate(`[document.documentElement.scrollWidth, document.documentElement.clientWidth]`);
  t.ok(content <= box, `${label}: sem rolagem horizontal`, `${content}px em ${box}`);
}

/* ── Versão CLI ──────────────────────────────────────────────────────────── */

async function ownAddress(page, t) {
  for (const [locale, skip, back] of [
    ["en", "skip to command line", "back to the site"],
    ["pt-BR", "pular para a linha de comando", "voltar ao site"],
  ]) {
    await page.open(`/${locale}/terminal`);
    await page.waitFor(`!document.querySelector("[data-boot]")`, "o boot terminar");
    t.equal(await page.evaluate(`document.documentElement.lang`), locale, `${locale}: idioma do documento`);
    t.ok(await page.evaluate(visible("#cmd")), `${locale}: há um prompt`);
    t.equal(
      await page.evaluate(`[...document.querySelectorAll("a[href]")].slice(0, 2).map((a) => a.textContent.replace("←", "").trim().toLowerCase())`),
      [skip, back],
      `${locale}: primeiro o skip link, depois a volta ao site`,
    );
    const meta = await page.evaluate(`({
      canonical: new URL(${$("link[rel=canonical]")}.href).pathname,
      langs: [...document.querySelectorAll("link[rel=alternate][hreflang]")].map((l) => new URL(l.href).pathname).sort(),
      robots: ${$("meta[name=robots]")}?.content ?? "",
      h1: document.querySelectorAll("h1").length,
    })`);
    t.equal(meta.canonical, `/${locale}/terminal`, `${locale}: endereço canônico próprio`);
    t.equal([...new Set(meta.langs)], ["/en/terminal", "/pt-BR/terminal"], `${locale}: hreflang dos dois idiomas`);
    t.ok(!/noindex/.test(meta.robots), `${locale}: indexável`, meta.robots);
    t.equal(meta.h1, 1, `${locale}: um único h1`);
    t.ok(!(await page.evaluate(`fetch("/sitemap.xml").then((r) => r.text())`)).includes("terminal"), `${locale}: fora do sitemap`);
    await noOverflow(page, t, locale);
    t.equal(
      await page.evaluate(`[...document.querySelectorAll("header > *")].filter((el) => el.checkVisibility() && el.getBoundingClientRect().right > document.documentElement.clientWidth).map((el) => el.textContent)`),
      [],
      `${locale}: a barra cabe, com a volta e o relógio`,
    );

    await page.open(`/${locale}`);
    t.ok(!(await page.evaluate(`!!${$("#cmd")}`)), `${locale}: a home não exibe o terminal`);
    t.equal(await page.evaluate(`document.querySelectorAll("h1").length`), 1, `${locale}: a home tem um único h1`);
  }
  const unknown = await page.evaluate(`fetch("/fr/terminal").then((r) => r.status)`);
  t.equal(unknown, 404, "idioma desconhecido: 404");
  /* Só o 404 pedido acima. */
  t.equal(page.errors.filter((error) => !/404/.test(error)), [], "nenhum erro no console");
}

async function oldCommands(page, t) {
  await page.beforeLoad(BOOTED);
  const opens = async (path, expected) => {
    await page.open(path);
    await page.waitFor(`!document.querySelector("[data-boot]") && document.activeElement?.id === "cmd"`, "o terminal pronto");
    await sleep(400);
    t.equal(decodeURIComponent(await page.evaluate(address)), expected, `${path} leva a ${expected}`);
  };
  const printed = (name) => `[...document.querySelectorAll("main section")].some((el) => (el.getAttribute("aria-label") || "").endsWith(" ${name}"))`;

  await opens("/en?cmd=projects", "/en/terminal?cmd=projects");
  t.ok(await page.evaluate(printed("projects")), "com a listagem de projetos impressa");

  await page.evaluate(`sessionStorage.removeItem("maarkn-term")`);
  await opens("/pt-BR?cmd=skills;contact", "/pt-BR/terminal?cmd=skills;contact");
  t.ok((await page.evaluate(printed("skills"))) && (await page.evaluate(printed("contact"))), "os dois comandos impressos");

  await page.evaluate(`sessionStorage.removeItem("maarkn-term")`);
  await opens("/en?cmd=%3Cscript%3E", "/en/terminal?cmd=<script>");
  t.equal(await page.evaluate(`document.querySelectorAll("main section").length`), 1, "entrada inválida: nada é executado");

  t.equal(page.errors, [], "nenhum erro no console");
}

/** Executa, navega e volta: a tela reconstruída e o histórico, no endereço novo. */
async function rebuilt(page, t) {
  await page.beforeLoad(BOOTED);
  await page.open("/en/terminal");
  await page.waitFor(`document.activeElement?.id === "cmd"`, "o prompt com o foco");
  const run = async (text) => {
    await page.type(text);
    await page.press("Enter");
    await sleep(200);
  };
  await run("whoami");
  await run("projects");
  await run("open 1");
  await page.waitFor(`/^\\/en\\/projects\\/./.test(location.pathname)`, "o projeto", 8000);
  await page.waitFor(`document.activeElement?.tagName === "H1"`, "o foco no título do projeto", 5000);
  await page.evaluate(`history.back()`);
  await page.waitFor(`location.pathname === "/en/terminal" && document.activeElement?.id === "cmd"`, "voltar à Versão CLI", 8000);
  await sleep(500);
  const blocks = await page.evaluate(`[...document.querySelectorAll("main section")].map((el) => (el.getAttribute("aria-label") || "").split(" ").at(-1))`);
  t.equal(blocks.slice(-2), ["whoami", "projects"], "a tela mostra whoami e projects");
  await page.press("ArrowUp");
  t.equal(await page.evaluate(`${$("#cmd")}.value`), "open 1", "o histórico recupera open 1");
  await page.press("Escape");
  await run("cd ~");
  t.equal(await page.evaluate(address), "/en/terminal", "cd ~ fica no início da Versão CLI");
  await run("cd blog");
  await arrive(page, "/en/blog");
  t.ok(await page.evaluate(`!!document.querySelector("main h1") && !document.querySelector("main a[href^='/en/terminal']")`), "cd blog abre as notas, sem o retorno por comando");
  /* As páginas não voltam mais por comando: a Versão CLI é aberta pelo rodapé
     (e, no celular, pelo menu do topo). */
  await page.click("footer a[href='/en/terminal']");
  await arrive(page, "/en/terminal");
  t.ok(true, "o rodapé volta à Versão CLI");
  t.equal(page.errors, [], "nenhum erro no console");
}

async function cliWithoutScript(page, t) {
  await page.call("Emulation.setScriptExecutionDisabled", { value: true });
  await page.open("/en/terminal");
  const links = await page.evaluate(`[...document.querySelectorAll("a[href]")].filter((a) => a.checkVisibility()).map((a) => a.getAttribute("href"))`);
  for (const href of ["/en", "/en/projects", "/en/career", "/en/blog", "/en/links", "/cv/marco-filho.pdf"]) {
    t.ok(links.includes(href), `link para ${href}`, links.join(" "));
  }
  t.ok(links.some((href) => /linkedin/.test(href)) && links.some((href) => /github/.test(href)), "links para LinkedIn e GitHub");
  const hidden = await page.evaluate(`(() => {
    const a = ${$('main a[href="/en/projects"]')}; a.scrollIntoView({ block: "center" });
    const r = a.getBoundingClientRect();
    return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) !== a;
  })()`);
  t.ok(!hidden, "nada cobre os links");
  await page.click('main a[href="/en/projects"]');
  await page.waitFor(`location.pathname === "/en/projects"`, "navegar para projetos", 8000);
  t.ok((await page.evaluate(`document.body.innerText`)).includes("Remote Harness") || (await page.evaluate(`document.body.innerText`)).includes("remote-harness"), "e os projetos estão lá");
}

async function cliAxe(page, t) {
  await page.beforeLoad(BOOTED);
  for (const palette of ["soft", "classic"]) {
    await page.open("/en/terminal");
    await page.evaluate(`localStorage.setItem("maarkn-theme", "${palette}")`);
    await page.open("/en/terminal");
    await page.waitFor(`document.documentElement.dataset.theme === "${palette}" && document.activeElement?.id === "cmd"`, palette);
    await sleep(300);
    await axe(page, t, `Versão CLI em ${palette}`, { atLeast: 15 });
  }
}

/* ── Versão CLI: ida e volta ─────────────────────────────────────────────── */

async function roundTrip(page, t, width) {
  const back = async (expected, label) => {
    await page.waitFor(`location.pathname === "/pt-BR/terminal" && document.activeElement?.id === "cmd"`, "a Versão CLI", 8000);
    await page.click("header a");
    await arrive(page, expected);
    t.equal(await page.evaluate(address), expected, label);
  };
  const from = "/pt-BR/projects?cat=ai";
  await site(page, from);
  /* No topo do N1 a Versão CLI fica no menu do celular; em toda largura, no rodapé. */
  if (width < WIDE) {
    await openMenu(page);
    await page.click('header nav a[href="/pt-BR/terminal"]');
    await back(from, "pelo menu do topo: volta à página em que estava, com o filtro");
  }

  await page.click('footer a[href="/pt-BR/terminal"]');
  await back(from, "pelo rodapé: volta à página em que estava, com o filtro");

  await openSearch(page, "versao cli");
  await page.press("Enter");
  await back(from, "pela busca: idem");

  /* Troca de idioma na Versão CLI: a volta é à mesma página, no idioma novo. */
  await page.click('footer a[href="/pt-BR/terminal"]');
  await page.waitFor(`document.activeElement?.id === "cmd"`, "o prompt", 8000);
  await page.type("lang en");
  await page.press("Enter");
  await page.waitFor(`location.pathname === "/en/terminal"`, "a Versão CLI em inglês", 8000);
  await sleep(400);
  t.equal(await page.evaluate(`${$("header a")}.getAttribute("href")`), "/en/projects?cat=ai", "a volta acompanha o idioma");

  await page.evaluate(`sessionStorage.clear()`);
  await page.evaluate(`sessionStorage.setItem("maarkn-booted", "1")`);
  await page.open("/pt-BR/terminal");
  await page.waitFor(`document.activeElement?.id === "cmd"`, "o prompt", 8000);
  await page.click("header a");
  await arrive(page, "/pt-BR");
  t.ok(true, "sem página anterior, volta à home");
  t.ok(await page.evaluate(`!!document.querySelector("header nav") && ${visible("footer a[href='/pt-BR/terminal']")}`), "com a estrutura do site");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── topo e rodapé ───────────────────────────────────────────────────────── */

/**
 * O topo (spec site-chrome, "Topo"): a marca, o Resumo, as seções da home, a
 * busca, o som, o idioma e Contato; abaixo de 1031 px, o menu no lugar das
 * seções e da busca. Fixo sobre a página, sólido depois de 48 px, com a linha
 * do quanto se leu. O rodapé: a marca, a hora de Goiânia, as páginas, a Versão
 * CLI, o movimento e a volta ao início.
 */
async function top(page, t, { width }) {
  const wide = width >= WIDE;
  for (const [path, locale] of [["/pt-BR", "pt-BR"], ["/en/projects", "en"]]) {
    const label = path;
    const c = words(locale).n1.chrome;
    await site(page, path);
    for (const [what, selector, shown] of [
      ["a marca", `header a[href="/${locale}"][aria-label=${JSON.stringify(c.brand.label)}]`, true],
      ["o Resumo", "header nav > button[aria-haspopup=dialog]", wide],
      ["as seções", "header nav > a", wide],
      ["a busca", "header button[aria-keyshortcuts]", wide],
      ["o som", "header button[aria-pressed]", true],
      ["o idioma", "header a[hreflang]", true],
      ["Contato", `header a[href="/${locale}#contact"]`, true],
      ["o menu", "header button[aria-controls]", !wide],
    ]) {
      t.equal(await page.evaluate(visible(selector)), shown, `${label}: ${what} ${shown ? "no topo" : "fora do topo"}`);
    }
    if (wide) {
      t.equal(
        await page.evaluate(`[...document.querySelectorAll("header nav > a")].map((a) => a.textContent.trim())`),
        ["engineering", "projects", "method", "career", "about"].map((key) => c.sections[key]),
        `${label}: as seções da home, na ordem`,
      );
    }
    await noOverflow(page, t, label);

    /* Rodapé: as páginas, a Versão CLI, a hora, o movimento e o início. */
    t.equal(
      await page.evaluate(`[...document.querySelectorAll("footer ul a")].map((a) => a.getAttribute("href"))`),
      [...["career", "projects", "summary", "blog", "links", "terminal"].map((p) => `/${locale}/${p}`)],
      `${label}: o rodapé lista as páginas e a Versão CLI`,
    );
    const clock = await page.evaluate(`${$("footer time")}?.textContent ?? ""`);
    t.ok(/^\d\d:\d\d$/.test(clock), `${label}: a hora de Goiânia no rodapé`, clock);
    t.ok(await page.evaluate(visible("footer button")), `${label}: o botão do movimento à vista`);

    /* O topo continua lá, inteiro, e sólido, depois de rolar; a linha do que se leu chega ao fim. */
    const before = await page.evaluate(`getComputedStyle(${$("header")}).backgroundColor`);
    await page.scroll({ to: "bottom" });
    await sleep(300);
    const after = await page.evaluate(`(() => {
      const top = ${$("header")};
      const r = top.getBoundingClientRect();
      return { top: r.top, fits: r.right <= document.documentElement.clientWidth, scrolled: top.hasAttribute("data-scrolled"),
        color: getComputedStyle(top).backgroundColor, read: Number(top.style.getPropertyValue("--read")) };
    })()`);
    t.equal([after.top, after.fits, after.scrolled], [0, true, true], `${label}: o topo acompanha a rolagem, marcado como rolado`);
    t.ok(after.color !== before, `${label}: e fica sólido`, `${before} → ${after.color}`);
    t.ok(after.read > 0.98, `${label}: a linha do que se leu chega ao fim`, `${after.read}`);
    await axe(page, t, `${label}, no fim`);
    await measureContrast(page, t, `${label}, rodapé`, "footer", 6);
    await page.scroll({ to: "top" });
    await sleep(300);
    t.ok(!(await page.evaluate(`${$("header")}.hasAttribute("data-scrolled")`)), `${label}: de volta ao alto, o topo transparente`);
    /* No celular, numa página interna, o botão do Rádio toma o lugar do nome ao lado da marca desde a carga: sobram a marca e o idioma. */
    await measureContrast(page, t, `${label}, topo`, "header", wide || path === "/pt-BR" ? 3 : 2);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/** O menu do celular: as seções, a busca, as páginas e a Versão CLI; fecha pela escolha, pelo Esc e por fora. */
async function phoneMenu(page, t) {
  const c = words("en").n1.chrome;
  await site(page, "/en/projects");
  await page.scroll({ to: 300 });
  const y = (await page.scrollState(null)).top;
  await openMenu(page);
  t.ok(await page.evaluate(`document.documentElement.hasAttribute("data-n1-menu")`), "aberto, o menu trava a página de trás");
  t.ok(await page.evaluate(`${$("header nav")}.contains(document.activeElement)`), "o foco entra no menu", await page.evaluate(focused));
  t.equal(
    await page.evaluate(`[...document.querySelectorAll("header nav a")].filter((a) => a.checkVisibility()).map((a) => a.getAttribute("href"))`),
    [
      "/en#engineering", "/en/projects", "/en#method", "/en#career", "/en#about",
      "/en/career", "/en/projects", "/en/summary", "/en/blog", "/en/links", "/en/terminal",
    ],
    "o menu lista as seções, as páginas e a Versão CLI",
  );
  t.ok(
    await page.evaluate(`[...document.querySelectorAll("header nav button")].some((b) => b.checkVisibility() && b.textContent.trim() === ${JSON.stringify(words("en").search.open)})`),
    "e a busca",
  );
  t.equal(
    await page.evaluate(`[...document.querySelectorAll("header nav ul a[aria-current]")].map((a) => a.textContent + ":" + a.getAttribute("aria-current"))`),
    [`${words("en").pages.projects}:page`],
    "a página atual marcada",
  );
  await measureContrast(page, t, "menu aberto", "header", 8);
  await axe(page, t, "menu aberto");

  await page.press("Escape");
  await sleep(150);
  t.equal(
    await page.evaluate(`[${$("header button[aria-controls]")}.getAttribute("aria-expanded"), document.activeElement.getAttribute("aria-label")]`),
    ["false", c.menu],
    "Esc fecha e devolve o foco ao botão",
  );
  t.equal((await page.scrollState(null)).top, y, "e a página continua onde estava");

  await openMenu(page);
  await page.mouse("mousePressed", { x: 20, y: (await page.evaluate("innerHeight")) - 20 });
  await page.mouse("mouseReleased", { x: 20, y: (await page.evaluate("innerHeight")) - 20 });
  await sleep(200);
  t.equal(await page.evaluate(`${$("header button[aria-controls]")}.getAttribute("aria-expanded")`), "false", "um toque fora do topo fecha");

  await openMenu(page);
  await page.click('header nav ul a[href="/en/projects"]');
  await sleep(300);
  t.equal(await page.evaluate(`${$("header button[aria-controls]")}.getAttribute("aria-expanded")`), "false", "escolher a página atual fecha o menu");
  await openMenu(page);
  await page.click('header nav ul a[href="/en/career"]');
  await arrive(page, "/en/career");
  t.equal(await page.evaluate(`${$("header button[aria-controls]")}.getAttribute("aria-expanded")`), "false", "escolher outra também");
  t.ok(!(await page.evaluate(`document.documentElement.hasAttribute("data-n1-menu")`)), "e a página volta a rolar");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** O item atual: a página no topo (projetos, carreira) e no rodapé; na home, a seção que se lê. */
async function currentPage(page, t, width) {
  const w = words("pt-BR");
  const marks = `({
    top: [...document.querySelectorAll("header nav > a[aria-current]")].map((a) => a.textContent + ":" + a.getAttribute("aria-current")),
    foot: [...document.querySelectorAll("footer a[aria-current]")].map((a) => a.textContent + ":" + a.getAttribute("aria-current")),
  })`;
  for (const [path, top, foot] of [
    ["/pt-BR/projects", [`${w.n1.chrome.sections.projects}:page`], [`${w.pages.projects}:page`]],
    ["/pt-BR/projects/remote-harness", [`${w.n1.chrome.sections.projects}:true`], []],
    ["/pt-BR/career", [`${w.n1.chrome.sections.career}:page`], [`${w.pages.career}:page`]],
    ["/pt-BR/blog", [], [`${w.pages.blog}:page`]],
  ]) {
    await site(page, path);
    t.equal(await page.evaluate(marks), { top, foot }, `${path}: o item atual`);
  }
  /* Na home, a seção que se lê é a atual do topo. */
  await site(page, "/pt-BR");
  await page.evaluate(`window.scrollTo({ top: document.getElementById("method").getBoundingClientRect().top + scrollY + 200, behavior: "instant" })`);
  await page.waitFor(`!!document.querySelector('header nav > a[aria-current="location"]')`, "a seção atual", 3000).catch(() => {});
  t.equal(
    (await page.evaluate(marks)).top,
    [`${w.n1.chrome.sections.method}:location`],
    "na home, a seção que se lê",
  );
  /* O que um leitor de tela recebe: o estado está na árvore de acessibilidade. */
  await site(page, "/pt-BR/projects");
  if (width < WIDE) await openMenu(page);
  const { nodes } = await page.call("Accessibility.getFullAXTree", {});
  const link = nodes.find((n) => n.role?.value === "link" && n.name?.value === w.pages.projects && !n.ignored);
  t.ok(link, "o link da página está na árvore de acessibilidade");
  t.equal(
    await page.evaluate(`(() => { const el = ${$(width < WIDE ? "header nav ul a[aria-current]" : "footer a[aria-current]")}; return [el.ariaCurrent, el.textContent] })()`),
    ["page", w.pages.projects],
    "com o estado de página atual",
  );
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Tab pela página: skip link, topo na ordem em que se vê, foco sempre à vista. */
async function keyboard(page, t, width) {
  const c = words("en").n1.chrome;
  const wide = width >= WIDE;
  await site(page, "/en/projects");
  await page.press("Tab");
  t.equal(await page.evaluate(focused), `A: ${c.skip}`, "o primeiro Tab é o skip link");
  t.ok(await page.evaluate(`${$("a[href='#content']")}.getBoundingClientRect().width > 80`), "e ele aparece");

  const stops = [];
  for (let i = 0; i < 16; i++) {
    await page.press("Tab");
    await sleep(90);
    const stop = await page.evaluate(`(() => {
      const el = document.activeElement;
      if (!el.closest("header")) return null;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return { name: el.getAttribute("aria-label") || el.textContent.trim(), x: r.left, ring: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2 };
    })()`);
    if (!stop) break;
    stops.push(stop);
  }
  t.equal(
    stops.map(({ name }) => name),
    [
      c.brand.label,
      ...(wide ? [c.overview, ...["engineering", "projects", "method", "career", "about"].map((key) => c.sections[key]), words("en").search.open] : []),
      /* O som se chama "Sound"; ligado ou não é o estado do botão (aria-pressed). */
      c.sound.name,
      `${c.language}, ${words("en").language.names["pt-BR"]}`,
      c.contact,
      ...(wide ? [] : [c.menu]),
    ],
    "todo controle do topo é alcançado",
  );
  t.ok(stops.every(({ x }, i) => i === 0 || x > stops[i - 1].x), "na ordem em que se vê");
  t.equal(stops.filter(({ ring }) => !ring).map(({ name }) => name), [], "com o foco visível");

  /* Chegar a um controle do topo não mexe na rolagem da página. */
  await page.scroll({ to: "bottom" });
  const { top: y } = await page.scrollState(null);
  t.ok(y > 0, "a página rola", `${y}px`);
  await page.evaluate(`${$("header a")}.focus()`);
  for (let i = 0; i < 3; i++) await page.press("Tab");
  await sleep(700);
  t.equal((await page.scrollState(null)).top, y, "o foco no topo não rola a página");

  /* O skip link leva ao conteúdo. */
  await page.evaluate(`document.activeElement.blur()`);
  await site(page, "/en/projects");
  await page.press("Tab");
  await page.press("Enter");
  await sleep(300);
  t.equal(await page.evaluate(`document.activeElement.id`), "content", "o skip link leva o foco ao conteúdo");
  t.equal(await page.evaluate(covered("#content h1")), null, "e o título não fica atrás do topo");

  if (!wide) {
    await page.evaluate(`${$("header button[aria-controls]")}.focus()`);
    await page.press("Enter");
    await page.waitFor(`${$("header button[aria-controls]")}.getAttribute("aria-expanded") === "true"`, "o menu abrir pelo teclado", 3000);
    await sleep(150);
    t.ok(await page.evaluate(`${$("header nav")}.contains(document.activeElement)`), "o Enter abre o menu, com o foco no primeiro item", await page.evaluate(focused));
    await page.press("Tab");
    t.ok(await page.evaluate(`${$("header nav")}.contains(document.activeElement)`), "o Tab anda pelo menu");
    await page.press("Escape");
    t.equal(
      await page.evaluate(`[${$("header button[aria-controls]")}.getAttribute("aria-expanded"), document.activeElement.getAttribute("aria-label")]`),
      ["false", c.menu],
      "Esc fecha e devolve o foco",
    );
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/** As animações que rodam agora, anotadas a cada 10 ms desde antes dos scripts da página. */
const WATCH_MOTION = `window.__moved = [];
  setInterval(() => {
    for (const a of document.getAnimations()) {
      const { duration } = a.effect.getComputedTiming();
      if (a.playState === "running" && duration > 1) window.__moved.push((a.animationName || a.transitionProperty) + " " + (a.effect.pseudoElement || a.effect.target?.className));
    }
  }, 10);`;

/** Com o sistema em movimento reduzido: o topo, a busca e a passagem de página sem nada se mexer. */
async function reducedMotion(page, t, width) {
  await site(page, "/en", { motion: "reduce", before: WATCH_MOTION });
  t.equal(await page.evaluate(`document.documentElement.getAttribute("data-motion")`), "reduce", "o sistema pede movimento reduzido");
  await page.hover("header a[hreflang]");
  await sleep(300);
  await openSearch(page, "career");
  await page.press("Enter");
  await arrive(page, "/en/career");
  t.equal(await page.evaluate(focused), `H1: ${words("en").n1.pages.career.title}`, "a página troca, e o foco vai ao título");
  await page.evaluate(`history.back()`);
  await arrive(page, "/en");
  if (width < WIDE) {
    await openMenu(page);
    await page.press("Escape");
  }
  await page.scroll({ to: 1200 });
  await sleep(300);
  t.equal([...new Set(await page.evaluate(`window.__moved`))], [], "nada anima");
  t.equal(page.errors, [], "nenhum erro no console");
}

/**
 * O botão do movimento no rodapé: liga e desliga o movimento reduzido na hora,
 * vale contra o sistema e sobrevive à recarga e à troca de idioma. "Voltar ao
 * início" leva ao topo, com o foco no título.
 */
async function footer(page, t) {
  const f = words("en").n1.chrome.footer;
  const motion = `[document.documentElement.getAttribute("data-motion"), localStorage.getItem("maarkn-motion"), [...document.querySelectorAll("footer button")].map((b) => b.textContent).join()]`;
  await site(page, "/en/projects");
  t.equal(await page.evaluate(motion), [null, null, f.reduce], "sem escolha, o movimento do sistema");
  await page.click("footer button");
  await sleep(150);
  t.equal(await page.evaluate(motion), ["reduce", "reduce", f.enable], "o rodapé reduz o movimento, e a escolha fica");
  await page.reload();
  await ready(page);
  t.equal(await page.evaluate(motion), ["reduce", "reduce", f.enable], "depois de recarregar, continua");
  await page.click("header a[hreflang]");
  await page.waitFor(`location.pathname === "/pt-BR/projects"`, "a página em português", 8000);
  await ready(page);
  t.equal(
    await page.evaluate(motion),
    ["reduce", "reduce", words("pt-BR").n1.chrome.footer.enable],
    "e na troca de idioma",
  );
  await page.click("footer button");
  await sleep(150);
  t.equal(
    await page.evaluate(motion),
    [null, "full", words("pt-BR").n1.chrome.footer.reduce],
    "ativar de novo volta ao movimento, também escolhido",
  );

  /* Contra o sistema: a escolha salva vence nos dois sentidos. */
  await site(page, "/en/projects", { motion: "reduce" });
  t.equal(await page.evaluate(motion), [null, "full", f.reduce], "com o sistema em reduzir, a escolha de ativar vence");

  await page.scroll({ to: "bottom" });
  await page.click("footer a[href='#content']");
  await page.waitFor(`scrollY === 0`, "o topo", 4000).catch(() => {});
  t.equal((await page.scrollState(null)).top, 0, "voltar ao início leva ao topo");
  t.equal(await page.evaluate(`document.activeElement.tagName`), "H1", "com o foco no título");
  t.equal(await page.evaluate(address), "/en/projects", "sem mudar o endereço");
  t.equal(page.errors, [], "nenhum erro no console");
}

async function withoutScript(page, t, width) {
  const c = words("pt-BR").n1.chrome;
  await page.call("Emulation.setScriptExecutionDisabled", { value: true });
  await page.open("/pt-BR");
  t.ok(await page.evaluate(visible("h1")), "a abertura está visível");
  t.equal(
    await page.evaluate(`[...document.querySelectorAll("header [data-js], footer [data-js]")].filter((el) => el.checkVisibility({ visibilityProperty: true })).map((el) => el.getAttribute("aria-label") || el.textContent.trim())`),
    [],
    "nada que não responda: busca, som, menu, hora e movimento não aparecem",
  );
  t.ok(await page.evaluate(visible(`header a[aria-label=${JSON.stringify(c.brand.label)}]`)), "a marca, sim");
  t.equal(await page.evaluate(`${$("header a[hreflang]")}.getAttribute("href")`), "/en", "o idioma");
  t.ok(await page.evaluate(visible('header a[href="/pt-BR#contact"]')), "Contato");
  if (width >= WIDE) {
    t.ok(await page.evaluate(visible('header nav a[href="/pt-BR/summary"]')), "o Resumo é o link da página do resumo");
  }
  t.ok(await page.evaluate(visible('footer a[href="/pt-BR/terminal"]')), "e a Versão CLI no rodapé");
  await page.click('footer a[href="/pt-BR/projects"]');
  await page.waitFor(`location.pathname === "/pt-BR/projects" && document.readyState === "complete"`, "as páginas", 8000);
  t.ok(true, "as páginas são links que funcionam");
}

/**
 * Alvo de toque (spec site-chrome, "Celular"): no topo e no rodapé, nenhum
 * menor que 24 × 24 px (o link de idioma tem 24 de largura, design "Alvos de
 * toque"), e um não invade o outro, nem o botão do Rádio, que no celular rolado
 * sobe para o topo. No menu aberto, 44 px, como os controles das seções.
 */
async function touch(page, t, width) {
  await page.call("Emulation.setTouchEmulationEnabled", { enabled: true });
  await page.call("Emulation.setEmitTouchEventsForMouse", { enabled: false });
  await page.density(1, { mobile: true });
  await site(page, "/pt-BR");
  const measure = (scope, least) => page.evaluate(`(() => {
    const boxes = [];
    for (const el of document.querySelectorAll(${JSON.stringify(scope)})) {
      if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || !el.getBoundingClientRect().width) continue;
      const r = el.getBoundingClientRect();
      const before = getComputedStyle(el, "::before");
      const grown = before.content !== "none" && before.position === "absolute";
      const up = grown ? -Math.min(0, parseFloat(before.top) || 0) : 0, side = grown ? -Math.min(0, parseFloat(before.left) || 0) : 0;
      const width = Math.max(r.width + 2 * side, grown ? parseFloat(before.width) || 0 : 0);
      const height = Math.max(r.height + 2 * up, grown ? parseFloat(before.height) || 0 : 0);
      boxes.push({ name: el.getAttribute("aria-label") || el.textContent.trim(), x: r.left - side, y: r.top - up, w: width, h: height });
    }
    const meeting = [];
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
      const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (dx > 1 && dy > 1) meeting.push(a.name + " / " + b.name);
    }));
    return {
      coarse: matchMedia("(pointer: coarse)").matches,
      count: boxes.length,
      small: boxes.filter((b) => b.w < ${least} - 0.5 || b.h < ${least} - 0.5).map((b) => b.name + " " + Math.round(b.w) + "x" + Math.round(b.h)),
      meeting,
    };
  })()`);
  const top = "header :is(a, button), button[data-radio]";
  let found = await measure(top, 24);
  t.ok(found.coarse, "a emulação é de toque");
  t.ok(found.count >= 4, "há alvos no topo", `${found.count}`);
  t.equal(found.small, [], "no topo, nenhum alvo abaixo de 24 px");
  t.equal(found.meeting, [], "e nenhum invade outro");
  await page.scroll({ to: 600 });
  await sleep(400);
  found = await measure(top, 24);
  t.equal(found.meeting, [], "rolado, com o Rádio no lugar dele, nenhum invade outro");
  await page.scroll({ to: "bottom" });
  await sleep(300);
  found = await measure("footer :is(a, button), button[data-radio]", 24);
  t.equal(found.small, [], "no rodapé, nenhum alvo abaixo de 24 px");
  t.equal(found.meeting, [], "e nenhum invade outro, nem o botão do Rádio");
  if (width < WIDE) {
    await page.scroll({ to: "top" });
    await openMenu(page);
    /* O piso é o do topo (site-chrome, "Celular"); as seções do menu têm 44 px e as páginas, 40. */
    found = await measure("header nav :is(a, button)", 24);
    t.ok(found.count >= 10, "o menu aberto tem as seções, a busca e as páginas", `${found.count}`);
    t.equal(found.small, [], "no menu aberto, nenhum alvo abaixo de 24 px");
    t.equal(found.meeting, [], "e nenhum invade outro");
  }
}

/* ── busca ───────────────────────────────────────────────────────────────── */

async function searchOpens(page, t, width) {
  const asked = [];
  const off = page.on("Network.requestWillBeSent", ({ request }) => asked.push(new URL(request.url).pathname));
  await site(page, "/pt-BR");
  await page.waitFor(`document.readyState === "complete"`, "a carga");
  await sleep(1500);
  t.ok(!asked.some((path) => path.endsWith("search.json")), "o índice não é baixado antes de abrir");
  const before = asked.length;
  await openSearch(page);
  const chunks = asked.slice(before);
  t.ok(chunks.includes("/pt-BR/search.json"), "abrir baixa o índice", chunks.join(" "));
  t.ok(chunks.some((path) => path.endsWith(".js")), "e a janela", chunks.join(" "));
  t.equal(await page.evaluate(`document.activeElement.getAttribute("role")`), "combobox", "Ctrl+K abre a busca, no campo");
  await page.press("Escape");
  await page.waitFor(`!${$("dialog[open]")}`, "Esc fechar", 3000);
  await page.press("k", { meta: true });
  await page.waitFor(`!!${$("dialog[open] [role=option]")}`, "⌘K abrir", 3000);
  await page.press("k", { meta: true });
  await page.waitFor(`!${$("dialog[open]")}`, "⌘K fechar", 3000);
  const button = await searchButton(page, width);
  await page.click(button);
  await page.waitFor(`!!${$("dialog[open] [role=option]")}`, "o botão abrir", 3000);
  await page.press("Escape");
  await page.waitFor(`!${$("dialog[open]")}`, "Esc fechar de novo", 3000);
  await sleep(150);
  if (width >= WIDE) {
    t.equal(await page.evaluate(focused), `BUTTON: ${words("pt-BR").search.open}`, "o foco volta ao botão");
  } else {
    t.ok(await page.evaluate(`document.activeElement.tagName === "BUTTON" && !!document.activeElement.closest("header")`), "o foco volta ao topo", await page.evaluate(focused));
  }
  t.equal(asked.filter((path) => path.endsWith("search.json")).length, 1, "o índice é baixado uma vez");
  off();
  t.equal(page.errors, [], "nenhum erro no console");
}

async function searchFinds(page, t) {
  const s = words("pt-BR").search;
  await site(page, "/pt-BR");
  const index = await page.evaluate(`fetch("/pt-BR/search.json").then((r) => r.json())`);
  t.equal(index.filter((item) => item.kind === "theme").length, 0, "o índice não tem tema: o site tem um visual só");
  const withFlutter = index.filter((item) => item.terms.includes("Flutter")).map((item) => item.id);
  t.ok(
    withFlutter.some((id) => id.startsWith("project-")) && withFlutter.some((id) => id.startsWith("experience-")),
    "há projetos e experiências com Flutter",
  );
  await openSearch(page, "flutter");
  const found = await page.evaluate(results);
  t.equal(withFlutter.filter((id) => !found.includes(id)), [], "a busca acha todos");
  t.equal(await page.evaluate(`${$("dialog[open] [role=status]")}.textContent`), s.count.many.replace("{count}", String(found.length)), "e anuncia quantos");

  const look = async (text, expected, label) => {
    await page.press("Escape");
    await page.waitFor(`!${$("dialog[open]")}`, "fechar", 3000);
    await openSearch(page, text);
    t.equal((await page.evaluate(results))[0], expected, label);
  };
  /* A Carreira se chama "experiência" na busca, e a seção do mesmo nome vem logo depois dela (search.ts). */
  await look("EXPERIENCIA", "page-career", "sem acento e em maiúsculas");
  t.equal((await page.evaluate(results)).slice(0, 2), ["page-career", "section-career"], "a página, e a seção Experiência logo depois");
  await look("currículo", "cv", "o CV");
  await look("contato", "section-contact", "uma seção");
  await look("remote harness", "project-remote-harness", "um projeto");
  await look("nectar", "experience-nectar-crm", "uma experiência");
  await look("ingles", "language", "o idioma");
  await look("xyzzy", "ask", "nada: oferece o Rádio");
  t.equal(await page.evaluate(`${$("dialog[open] [role=status]")}.textContent`), s.none.replace("{query}", "xyzzy"), "e diz que não achou");
  for (const text of ["tema claro", "dark theme"]) {
    await page.press("Escape");
    await page.waitFor(`!${$("dialog[open]")}`, "fechar", 3000);
    await openSearch(page, text);
    t.equal((await page.evaluate(results)).filter((id) => /theme/.test(id)), [], `"${text}": nenhum resultado troca o visual do site`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

async function searchKeyboard(page, t) {
  await site(page, "/en");
  await openSearch(page, "flutter");
  const found = await page.evaluate(results);
  await page.press("ArrowDown");
  await page.press("ArrowDown");
  await page.press("ArrowUp");
  const active = `document.getElementById(document.activeElement.getAttribute("aria-activedescendant"))?.dataset.result`;
  t.equal(await page.evaluate(active), found[1], "as setas andam na lista");
  t.equal(await page.evaluate(`[...document.querySelectorAll("dialog[open] [aria-selected=true]")].map((el) => el.dataset.result)`), [found[1]], "e marcam um só");
  await page.press("ArrowUp");
  await page.press("ArrowUp");
  t.equal(await page.evaluate(active), found.at(-1), "e dão a volta");
  t.ok(
    await page.evaluate(`(() => {
      const list = ${$("dialog[open] [role=listbox]")}.getBoundingClientRect();
      const el = ${$("dialog[open] [aria-selected=true]")}.getBoundingClientRect();
      return el.top >= list.top - 1 && el.bottom <= list.bottom + 1;
    })()`),
    "o escolhido fica à vista",
  );
  await page.press("ArrowDown");
  await page.press("Enter");
  const href = `/en/projects/${found[0].replace("project-", "")}`;
  await arrive(page, href);
  t.ok(!(await page.evaluate(`!!${$("dialog[open]")}`)), "Enter vai, e a janela fecha");
  t.equal(await page.evaluate(`document.activeElement.tagName`), "H1", "com o foco no título da página");
  t.equal(page.errors, [], "nenhum erro no console");
}

async function searchActs(page, t) {
  await site(page, "/en/projects?cat=ai");
  await openSearch(page, "portugues");
  await page.press("Enter");
  await page.waitFor(`${address} === "/pt-BR/projects?cat=ai"`, "a lista filtrada em português", 8000);
  await ready(page);
  t.equal(await page.evaluate(`document.documentElement.lang`), "pt-BR", "o idioma troca pela busca, com o filtro");

  await openSearch(page, "contato");
  await page.press("Enter");
  await arrive(page, "/pt-BR#contact");
  await scrollStopped(page);
  t.ok(await page.evaluate(focusIn("contact")), "uma seção: o foco vai a ela", await page.evaluate(focused));
  t.ok(await page.inView("#contact h2", null), "e ela está à vista");

  /* O Rádio abre na mesma página; sem chave, só se confere a pergunta. */
  await page.call("Fetch.enable", { patterns: [{ urlPattern: "*/api/chat*" }] });
  const asked = [];
  const off = page.on("Fetch.requestPaused", ({ requestId, request }) => {
    asked.push(request.postData ?? "");
    void page.call("Fetch.fulfillRequest", { requestId, responseCode: 503, body: "" });
  });
  await openSearch(page, "quanto custa um app? (urgente)");
  await page.press("Enter");
  await page.waitFor(`!!document.querySelector("dialog[open] form input[enterkeyhint=send]")`, "o Rádio", 8000);
  await page.waitFor(`document.querySelector("dialog[open]")?.textContent.includes("quanto custa um app? (urgente)")`, "a pergunta no Rádio", 8000);
  await sleep(300);
  t.equal(await page.evaluate(address), "/pt-BR#contact", "a página continua onde estava");
  t.ok(
    asked.some((body) => body.includes("quanto custa um app? (urgente)")),
    "a pergunta chega ao Rádio como foi escrita",
    asked.join(" ").slice(0, 200),
  );
  t.ok(!(await page.evaluate(address)).includes("quanto"), "e não pelo endereço");
  off();
  await page.call("Fetch.disable");
  t.equal(page.errors.filter((e) => !/503/.test(e)), [], "nenhum erro no console além da falha simulada");
}

/** Escolher onde já se está leva de novo ao começo: o router, sozinho, não sai do lugar. */
async function searchHere(page, t) {
  for (const [from, text, to] of [
    ["/en", "home", "/en"],
    ["/en/projects", "projects", "/en/projects"],
    ["/en/projects?cat=ai", "projects", "/en/projects"],
    ["/en/projects/remote-harness", "remote harness", "/en/projects/remote-harness"],
    ["/en#contact", "home", "/en"],
    ["/en/career", "career", "/en/career"],
  ]) {
    const label = `${from}, busca "${text}"`;
    await site(page, from);
    const { top: y } = await page.scroll({ to: "bottom" });
    t.ok(y > 100, `${label}: no fim da página`, `${y}px`);
    await openSearch(page, text);
    await page.press("Enter");
    await arrive(page, to, label);
    await page.waitFor(`scrollY === 0`, "o topo", 4000).catch(() => {});
    t.equal((await page.scrollState(null)).top, 0, `${label}: volta ao topo`);
    t.equal(await page.evaluate(`document.activeElement.tagName`), "H1", `${label}: com o foco no título`);
    t.equal(await page.evaluate(covered("h1")), null, `${label}: que está à vista`);
  }
  await site(page, "/en#contact");
  await page.scroll({ to: "top" });
  await page.evaluate(`document.activeElement.blur()`);
  await openSearch(page, "contact");
  await page.press("Enter");
  await scrollStopped(page);
  t.equal(await page.evaluate(address), "/en#contact", "a mesma seção: o mesmo endereço");
  t.ok(await page.evaluate(focusIn("contact")), "com o foco nela", await page.evaluate(focused));
  t.equal(await page.evaluate(covered("#contact h2")), null, "que está à vista");
  t.equal(page.errors, [], "nenhum erro no console");
}

async function searchLook(page, t) {
  await site(page, "/pt-BR");
  await openSearch(page, "flutter");
  await sleep(250);
  await axe(page, t, "busca");
  await measureContrast(page, t, "busca", "dialog[open]", 8);
  await page.hover("dialog[open] [role=option]");
  await sleep(400);
  await measureContrast(page, t, "busca com o ponteiro no escolhido", "dialog[open]", 8);
  await noOverflow(page, t, "busca");
  const box = await page.evaluate(`(() => { const r = ${$("dialog[open]")}.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight })()`);
  t.ok(box, "a janela cabe na tela");
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── idioma ──────────────────────────────────────────────────────────────── */

async function language(page, t) {
  const other = "header a[hreflang]";
  await site(page, "/pt-BR/projects/remote-harness", {
    before: `if (!localStorage.getItem("maarkn-theme")) { localStorage.setItem("maarkn-theme", "classic"); localStorage.setItem("maarkn-font", "daddytime"); }`,
  });
  await page.click(other);
  await page.waitFor(`location.pathname === "/en/projects/remote-harness"`, "o detalhe em inglês", 8000);
  await ready(page);
  t.equal(await page.evaluate(`document.documentElement.lang`), "en", "o documento em inglês");
  t.equal(
    await page.evaluate(`[document.documentElement.dataset.theme, document.documentElement.dataset.font, localStorage.getItem("maarkn-theme"), localStorage.getItem("maarkn-font")]`),
    ["classic", "daddytime", "classic", "daddytime"],
    "a paleta e a fonte da Versão CLI continuam, no documento e no armazenamento",
  );
  t.equal(await page.evaluate(`document.documentElement.dataset.siteTheme`), undefined, "e o site não ganha tema");
  await page.open("/");
  t.equal(await page.evaluate(address), "/en", "a próxima visita sem idioma cai no escolhido");

  await page.open("/en/projects?cat=ai");
  await ready(page);
  await page.click(other);
  await page.waitFor(`${address} === "/pt-BR/projects?cat=ai"`, "a lista filtrada em português", 8000);
  await ready(page);
  t.ok(true, "o filtro é mantido");
  await page.open("/");
  t.equal(await page.evaluate(address), "/pt-BR", "e a preferência acompanha");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Na home, o outro idioma abre na seção que se está lendo (language-link.tsx). */
async function languageOnHome(page, t) {
  await site(page, "/en");
  await page.evaluate(`window.scrollTo({ top: document.getElementById("method").getBoundingClientRect().top + scrollY + 40, behavior: "instant" })`);
  await sleep(400);
  await page.click("header a[hreflang]");
  await page.waitFor(`${address} === "/pt-BR#method"`, "a home em português, na seção", 8000).catch(() => {});
  t.equal(await page.evaluate(address), "/pt-BR#method", "a troca leva à mesma seção, no outro idioma");
  await ready(page);
  /* Uma carga com âncora: o documento chega à seção quando o layout assenta. */
  await page.waitFor(`${covered("#method h2")} === null`, "o título da seção à vista", 5000).catch(() => {});
  await scrollStopped(page);
  t.ok(await page.inView("#method h2", null), "que está à vista");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Nada do dicionário português na home em inglês. */
async function onlyEnglish(page, t) {
  const leaves = (value) => (typeof value === "string" ? [value] : Object.values(value).flatMap(leaves));
  const english = new Set(leaves(DICT.en));
  const portuguese = leaves(DICT["pt-BR"]).filter((text) => text.length > 3 && !english.has(text));
  await site(page, "/en");
  const text = await page.evaluate(`[document.body.innerText, ...[...document.querySelectorAll("[aria-label]")].map((el) => el.ariaLabel)].join("\\n")`);
  t.ok(text.length > 300, "há texto");
  const lines = new Set(text.split("\n").map((line) => line.trim()));
  /* O nome do outro idioma está nele de propósito ("PT, Português"). */
  const allowed = new Set([words("en").language.names["pt-BR"]]);
  t.equal(portuguese.filter((sentence) => lines.has(sentence) && !allowed.has(sentence)), [], "nenhuma frase em português");
  t.ok((await page.evaluate(`document.documentElement.lang`)) === "en", "e o documento se diz em inglês");
}

/* ── passagem entre páginas ──────────────────────────────────────────────── */

const COUNT_TRANSITIONS = `window.__transitions = 0;
  const start = Document.prototype.startViewTransition;
  if (start) Document.prototype.startViewTransition = function (...args) { window.__transitions++; return start.apply(this, args) };`;

async function focusTitle(page, t, width) {
  await site(page, "/en", { before: COUNT_TRANSITIONS });
  t.equal(await page.evaluate(`document.activeElement.tagName`), "BODY", "numa carga, o foco fica no começo do documento");
  const pages = [
    ["/en/career", words("en").n1.pages.career.title],
    ["/en/projects", null],
    ["/en/blog", null],
    ["/en", null],
  ];
  for (const [path, title] of pages) {
    await goTo(page, path, width);
    await arrive(page, path);
    await page.waitFor(`document.activeElement.tagName === "H1"`, `o foco no título de ${path}`, 5000);
    const [text, only] = await page.evaluate(`[document.activeElement.textContent, document.querySelectorAll("h1").length]`);
    t.ok(title === null ? text.length > 0 : text === title, `${path}: o foco está no título`, text);
    t.equal(only, 1, `${path}: um único h1`);
    /* A home volta aonde foi deixada (passagem:rolagem da home); as outras abrem no topo. */
    if (path !== "/en") t.equal(await page.evaluate(`scrollY`), 0, `${path}: no topo da página`);
    /* O que um leitor de tela lê: o nó com foco, o papel e o nome. */
    const { nodes } = await page.call("Accessibility.getFullAXTree", {});
    const node = nodes.find((n) => n.properties?.some((p) => p.name === "focused" && p.value.value === true && n.role?.value !== "RootWebArea"));
    /* O nome que o leitor de tela recebe vem do texto desenhado (em caixa alta) e sem o ponto, que é decoração. */
    const plain = (value) => (value ?? "").replace(/[.\s]+$/, "").trim().toUpperCase();
    t.equal([node?.role?.value, plain(node?.name?.value)], ["heading", plain(text)], `${path}: na árvore de acessibilidade, o título com foco`);
  }
  t.ok((await page.evaluate(`window.__transitions`)) >= pages.length, "com uma transição por página", `${await page.evaluate(`window.__transitions`)}`);
  t.equal(page.errors, [], "nenhum erro no console");
}

/** "Contato": a âncora, na própria home e a partir de outra página. */
async function anchor(page, t) {
  const talk = 'header a[href="/en#contact"]';
  const lands = async (label) => {
    await scrollStopped(page);
    t.ok(await page.evaluate(focusIn("contact")), `${label}: o foco vai ao contato`, await page.evaluate(focused));
    t.ok(await page.inView("#contact h2", null), `${label}: que está à vista`);
  };
  for (const [from, label] of [["/en", "na home"], ["/en/career", "de outra página"]]) {
    await site(page, from);
    await page.click(talk);
    await arrive(page, "/en#contact");
    await lands(label);
  }
  await page.press("Tab");
  t.ok(await page.evaluate(`document.activeElement.matches('#contact a[href^="mailto:"]')`), "e dali o Tab segue para o e-mail", await page.evaluate(focused));
  t.equal(page.errors, [], "nenhum erro no console");
}

/** `/career#<slug>`: na carga e na própria página, cada experiência para à vista. */
async function careerAnchors(page, t) {
  for (const path of ["/en/career#nectar-crm", "/pt-BR/career#collectprime"]) {
    await site(page, path);
    await sleep(300);
    const id = path.split("#")[1];
    t.ok((await page.scrollState(null)).top > 0, `${path}: a página rola até a experiência`);
    t.equal(await page.evaluate(covered(`#${id}`)), null, `${path}: e ela está à vista`);
  }
  const ids = await page.evaluate(`[...document.querySelectorAll("#content li[data-experience][id]")].map((el) => el.id)`);
  t.ok(ids.length > 3, "há experiências com âncora", ids.join(" "));
  for (const id of ids) {
    await page.evaluate(`location.hash = ${JSON.stringify(`#${id}`)}`);
    /* A rolagem do documento é suave (`data-scroll-behavior`): espera ela chegar, e parar. */
    await page.waitFor(`${covered(`[id="${id}"]`)} === null`, `#${id} à vista`, 4000).catch(() => {});
    await scrollStopped(page);
    t.equal(await page.evaluate(covered(`[id="${id}"]`)), null, `#${id}: à vista`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/**
 * De uma lista um pouco rolada a um item dela, com a roda e o ponteiro. O router
 * só rola quando o começo da página nova está fora da tela, e atrás do topo
 * ainda é dentro: entre uns 70 e 200 px, ele não rolaria.
 *
 * Da carreira uma experiência abre em janela, sobre a lista (n1-páginas:janela
 * da carreira): a página de uma experiência é alcançada pelas últimas
 * experiências do resumo, que só estão perto do topo a partir de 980 px.
 */
async function opensAtTop(page, t, width) {
  const item = (prefix) => `(() => {
    for (const a of document.querySelectorAll('main a[href^="${prefix}/"]')) {
      const r = a.getClientRects()[0];
      if (!r) continue;
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (y > 80 && y < innerHeight - 80 && a.contains(document.elementFromPoint(x, y))) return { x, y, href: a.getAttribute("href") };
    }
  })()`;
  for (const [list, offsets, prefix = list] of [
    ["/en/projects", [60, 100, 140, 180, 240, 400]],
    ...(width >= 980 ? [["/en/summary", [100, 140, 180], "/en/career"]] : []),
    ["/en/blog", [100, 140]],
    ["/pt-BR/projects", [140]],
  ]) {
    for (const offset of offsets) {
      const label = `${list}, de ${offset} px`;
      await site(page, list, { motion: "reduce" });
      const { top: left } = await page.scroll({ to: offset });
      t.ok(Math.abs(left - offset) <= 1, `${label}: a lista rolada`, `${left}px`);
      let point = await page.evaluate(item(prefix));
      if (!point) {
        /* Nada à vista nesta altura: o primeiro item vem para a tela, e a lista fica onde ele a deixou. */
        await page.evaluate(`${$(`main a[href^="${prefix}/"]`)}.scrollIntoView({ block: "center", behavior: "instant" })`);
        point = await page.evaluate(item(prefix));
      }
      if (!point) {
        t.ok(false, `${label}: um item à vista`);
        continue;
      }
      const from = (await page.scrollState(null)).top;
      await page.mouse("mousePressed", point);
      await page.mouse("mouseReleased", point);
      await arrive(page, point.href);
      await sleep(300);
      t.equal((await page.scrollState(null)).top, 0, `${label}: a página abre no topo`);
      t.equal(await page.evaluate(`document.activeElement.tagName`), "H1", `${label}: com o foco no título`);
      t.equal(await page.evaluate(covered("h1")), null, `${label}: que está à vista`);

      await page.scroll({ to: "bottom" });
      await page.evaluate(`history.back()`);
      await arrive(page, list);
      await sleep(300);
      const { top: back } = await page.scrollState(null);
      t.ok(Math.abs(back - from) <= 1, `${label}: voltar pelo navegador traz a lista onde estava`, `esperado ${from}, veio ${back}`);
    }
  }
  /* Para a frente, pelo histórico: também é o navegador que lembra. */
  await page.evaluate(`history.forward()`);
  await page.waitFor(`location.pathname.startsWith("/pt-BR/projects/")`, "o projeto", 8000);
  await sleep(700);
  const there = await page.scrollState(null);
  t.ok(there.top > 0, "avançar pelo histórico traz o projeto onde estava", `${there.top}px`);
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Um link para onde já se está: o topo da página, ou a seção, outra vez. */
async function linksHere(page, t, width) {
  const top = async (label) => {
    await page.waitFor(`scrollY === 0`, "o topo", 4000).catch(() => {});
    t.equal((await page.scrollState(null)).top, 0, `${label}: volta ao topo`);
    t.equal(await page.evaluate(`document.activeElement.tagName`), "H1", `${label}: com o foco no título`);
  };
  for (const [from, path] of [["/en/projects", "/en/projects"], ["/en/career", "/en/career"], ["/en/projects?cat=ai", "/en/projects"]]) {
    await site(page, from);
    await page.scroll({ to: "bottom" });
    if (width < WIDE) {
      await openMenu(page);
      await page.click(`header nav ul a[href="${path}"]`);
    } else {
      /* No topo, a seção dos projetos e a da carreira são a própria página quando se está nela. */
      await page.click(`header nav > a[href="${path}"]`);
    }
    await arrive(page, path);
    await top(`${from}, ${width < WIDE ? "menu do celular" : "topo"}`);
    await page.scroll({ to: "bottom" });
    await page.click(`footer a[href="${path}"]`);
    await top(`${from}, rodapé`);
  }
  for (const link of ['header a[href="/en#contact"]', 'footer a[href="/en"]']) {
    await site(page, "/en");
    for (const time of ["uma vez", "e outra"]) {
      if (link.startsWith("header")) await page.scroll({ to: "top" });
      else await page.scroll({ to: "bottom" });
      await page.click(link);
      /* A rolagem é suave, e a home é longa: espera ela parar, não um tempo fixo. */
      await scrollStopped(page);
      if (link.startsWith("header")) {
        t.equal(await page.evaluate(address), "/en#contact", `${link}, ${time}: o endereço da seção`);
        t.ok(await page.evaluate(focusIn("contact")), `${link}, ${time}: o foco vai a ela`, await page.evaluate(focused));
        t.equal(await page.evaluate(covered("#contact h2")), null, `${link}, ${time}: que está à vista`);
      } else {
        t.equal(await page.evaluate(address), "/en", `${link}, ${time}: a home`);
        await top(`${link}, ${time}`);
      }
    }
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Uma carga não é uma passagem: nada esmaece, e tudo responde desde o começo. */
async function plainLoad(page, t) {
  await page.beforeLoad(COUNT_TRANSITIONS);
  for (const path of ["/en", "/en/projects", "/en/projects/remote-harness", "/en/blog"]) {
    await page.open(path);
    await ready(page);
    await sleep(400);
    t.equal(await page.evaluate(`window.__transitions`), 0, `${path}: nenhuma transição na carga`);
  }
}

async function withoutTransitions(page, t, width) {
  await site(page, "/pt-BR", { before: `delete Document.prototype.startViewTransition;` });
  t.equal(await page.evaluate(`typeof document.startViewTransition`), "undefined", "um navegador sem transições");
  await goTo(page, "/pt-BR/career", width);
  await arrive(page, "/pt-BR/career");
  t.equal(await page.evaluate(focused), `H1: ${words("pt-BR").n1.pages.career.title}`, "a troca acontece, com o foco no título");
  await goTo(page, "/pt-BR", width);
  await arrive(page, "/pt-BR");
  t.equal(await page.evaluate(`document.activeElement.tagName`), "H1", "e a volta também");
  await openSearch(page, "flutter");
  t.ok((await page.evaluate(results)).length > 1, "e a busca funciona");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Do meio da home a um projeto, e de volta por cada caminho. */
async function homeScroll(page, t, width) {
  await site(page, "/en");
  const { max } = await page.scroll({ to: "top" });
  t.ok(max > 60, "a home rola", `${max}px`);
  const middle = Math.round(max / 2);
  const toProject = async () => {
    await openSearch(page, "remote harness");
    await page.press("Enter");
    await arrive(page, "/en/projects/remote-harness");
  };
  const at = async (expected, label) => {
    await sleep(250);
    const { top: y } = await page.scrollState(null);
    t.ok(Math.abs(y - expected) <= 1, label, `esperado ${expected}, veio ${y}`);
  };

  await page.scroll({ to: middle });
  const left = (await page.scrollState(null)).top;
  await toProject();
  t.equal((await page.scrollState(null)).top, 0, "o projeto abre no topo");
  await page.scroll({ to: "bottom" });
  await page.evaluate(`history.back()`);
  await arrive(page, "/en");
  await at(left, "pelo voltar do navegador: na mesma posição");

  await toProject();
  await page.click('header a[href="/en"]');
  await arrive(page, "/en");
  await at(left, "pela marca: na mesma posição");
  await page.click('header a[href="/en"]');
  await scrollStopped(page);
  await at(0, "na home, a marca leva ao topo");

  /* A Versão CLI está no rodapé: a home fica onde ele está. */
  await page.scroll({ to: "bottom" });
  const foot = (await page.scrollState(null)).top;
  await page.evaluate(`document.activeElement.blur()`);
  await page.click('footer a[href="/en/terminal"]');
  await page.waitFor(`location.pathname === "/en/terminal" && document.activeElement?.id === "cmd"`, "a Versão CLI", 8000);
  await page.click("header a");
  await arrive(page, "/en");
  await at(foot, "pela Versão CLI: na mesma posição");
  /* De volta ao meio, onde a roda parar. */
  await page.scroll({ to: left });
  const middleAgain = (await page.scrollState(null)).top;

  if (width < WIDE) {
    await toProject();
    await openMenu(page);
    await page.click('header a[href="/en"]');
    await arrive(page, "/en");
    await at(middleAgain, "pela marca com o menu aberto: na mesma posição");
  }

  /* Para a frente e para trás pelo histórico. */
  await toProject();
  await page.evaluate(`history.back()`);
  await arrive(page, "/en");
  await page.evaluate(`history.forward()`);
  await arrive(page, "/en/projects/remote-harness");
  /* Avançar devolve o projeto ao topo, onde foi deixado, mas rolando desde a
     posição da home (a rolagem do documento é suave): espera-se o fim, como
     quem lê. Voltar no meio dela deixa a home onde a rolagem parou. */
  await scrollStopped(page);
  t.equal((await page.scrollState(null)).top, 0, "avançar traz o projeto onde foi deixado");
  await page.evaluate(`history.back()`);
  await arrive(page, "/en");
  await at(middleAgain, "depois de ir e vir pelo histórico: na mesma posição");
  t.equal(page.errors, [], "nenhum erro no console");
}

export function chromeCases({ width }) {
  return [
    { name: "cli:endereço", run: ownAddress },
    { name: "cli:comando no endereço antigo", run: oldCommands },
    { name: "cli:tela reconstruída", run: rebuilt },
    { name: "cli:sem JavaScript", run: cliWithoutScript },
    { name: "cli:axe", run: cliAxe },
    { name: "cli:ida e volta", run: (page, t) => roundTrip(page, t, width) },
    { name: "topo:estrutura", run: (page, t) => top(page, t, { width }) },
    ...(width < WIDE ? [{ name: "topo:menu do celular", run: phoneMenu }] : []),
    { name: "topo:página atual", run: (page, t) => currentPage(page, t, width) },
    { name: "topo:teclado", run: (page, t) => keyboard(page, t, width) },
    { name: "topo:movimento reduzido", run: (page, t) => reducedMotion(page, t, width) },
    { name: "topo:sem JavaScript", run: (page, t) => withoutScript(page, t, width) },
    { name: "topo:toque", run: (page, t) => touch(page, t, width) },
    { name: "rodapé:movimento e início", run: footer },
    { name: "busca:abrir e fechar", run: (page, t) => searchOpens(page, t, width) },
    { name: "busca:encontrar", run: searchFinds },
    { name: "busca:só teclado", run: searchKeyboard },
    { name: "busca:idioma, seção e Rádio", run: searchActs },
    { name: "busca:onde já se está", run: searchHere },
    { name: "busca:aparência", run: searchLook },
    { name: "idioma:página equivalente", run: language },
    { name: "idioma:seção lida na home", run: languageOnHome },
    { name: "idioma:home em inglês", run: onlyEnglish },
    { name: "passagem:foco no título", run: (page, t) => focusTitle(page, t, width) },
    { name: "passagem:âncora", run: anchor },
    { name: "passagem:âncora da carreira", run: careerAnchors },
    { name: "passagem:abre no topo", run: (page, t) => opensAtTop(page, t, width) },
    { name: "passagem:link para onde já se está", run: (page, t) => linksHere(page, t, width) },
    { name: "passagem:carga", run: plainLoad },
    { name: "passagem:sem transições", run: (page, t) => withoutTransitions(page, t, width) },
    { name: "passagem:rolagem da home", run: (page, t) => homeScroll(page, t, width) },
  ];
}
