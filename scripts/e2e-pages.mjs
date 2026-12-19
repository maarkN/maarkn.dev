/**
 * Casos da carreira, do resumo, das notas e dos links em scripts/e2e-site.mjs
 * (`rebrand-06-career-and-pages`): a linha do tempo e a lista, a janela de uma
 * experiência com endereço próprio, o resumo que se copia e se imprime em uma
 * folha, a leitura de uma nota e os canais, nos três temas. O que depende de
 * largura usa a do comando.
 */
import { axeSource, measureContrast } from "./e2e-holo.mjs";
import { save } from "./e2e-theme.mjs";

const THEMES = ["dusk", "light", "dracula"];
const BASE = process.env.E2E_BASE ?? "http://localhost:5050";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const js = JSON.stringify;
const $ = (selector) => `document.querySelector(${js(selector)})`;
const visible = (selector) =>
  `[...document.querySelectorAll(${js(selector)})].some((el) => el.checkVisibility() && el.getBoundingClientRect().width > 0)`;
const text = (selector) => `(${$(selector)}?.textContent ?? "").replace(/\\s+/g, " ").trim()`;
const address = `location.pathname + location.search + location.hash`;
const scrolled = `Math.round(document.scrollingElement.scrollTop)`;
const noSideways = `[document.documentElement.scrollWidth, document.documentElement.clientWidth]`;

const HYDRATED = `(() => {
  const el = document.querySelector("button[aria-keyshortcuts]");
  return !!el && Object.keys(el).some((key) => key.startsWith("__reactProps"));
})()`;

/** As experiências, da mais recente à mais antiga, como `src/lib/timeline.ts`. */
const EXPERIENCES = [
  "roost",
  "imobitech",
  "self-employed-freelance",
  "nectar-crm",
  "sevencred",
  "collectprime",
  "ecto-digital-senior",
  "vendorhub-sistemas",
  "ecto-digital-fullstack",
  "collectgram-jr",
];

async function site(page, path, { theme = "dusk", motion = "no-preference", before = "" } = {}) {
  await page.prefer({ scheme: "dark", motion });
  await page.beforeLoad(
    save({}) + `if (!localStorage.getItem("maarkn-site-theme")) localStorage.setItem("maarkn-site-theme", ${js(theme)});` + before,
  );
  await page.open(path);
  await page.waitFor(HYDRATED, "a página responder");
  await sleep(150);
}

async function axe(page, t, label, { atLeast = 10 } = {}) {
  await page.evaluate(`${axeSource()}; 0`);
  const found = await page.evaluate(`axe.run(document, { rules: { "target-size": { enabled: true } } }).then((r) => ({
    violations: r.violations.map((v) => v.id + ": " + v.nodes.map((n) => n.target.join(" ")).slice(0, 4).join(" | ")),
    contrast: (r.passes.find((p) => p.id === "color-contrast")?.nodes.length ?? 0)
      + (r.incomplete.find((p) => p.id === "color-contrast")?.nodes.length ?? 0),
  }))`);
  t.equal(found.violations, [], `axe, ${label}: nenhuma violação`);
  t.ok(found.contrast >= atLeast, `axe, ${label}: olhou o contraste`, `${found.contrast}`);
}

/* ── carreira ────────────────────────────────────────────────────────────── */

const card = (locale, slug) => `main ol[class*=list] a[href="/${locale}/career/${slug}"]`;
const bar = (locale, slug) => `main [data-timeline] a[href="/${locale}/career/${slug}"]`;
const windowTitle = text("dialog[open] h2");

/** Até o elemento parar no lugar: o texto novo da janela ainda pode estar assentando. */
async function steady(page, selector) {
  let last = "";
  for (let still = 0, i = 0; still < 3 && i < 40; i++) {
    await sleep(50);
    const now = await page.evaluate(`JSON.stringify(${$(selector)}?.getBoundingClientRect())`);
    still = now === last ? still + 1 : 0;
    last = now;
  }
}

/** A linha do tempo e a lista: cada experiência, nome, cargo e período, sobreposições (verificação 99). */
async function panorama(page, t, locale) {
  await site(page, `/${locale}/career`);
  t.equal(await page.evaluate(`document.querySelectorAll("h1").length`), 1, "um único h1");
  t.equal(
    await page.evaluate(`[...document.querySelectorAll("main ol[class*=list] > li")].map((li) => li.id)`),
    EXPERIENCES,
    "a lista, da mais recente à mais antiga, cada uma com a sua âncora",
  );
  const bars = await page.evaluate(`[...document.querySelectorAll("main [data-timeline] ol[aria-label] a")].map((a) => {
    const r = a.getBoundingClientRect();
    return { href: a.getAttribute("href"), name: a.textContent.replace(/\\s+/g, " ").trim(), top: Math.round(r.top), left: r.left, right: r.right };
  })`);
  t.equal(bars.length, EXPERIENCES.length, "uma barra por experiência");
  const roles = await page.evaluate(`[...document.querySelectorAll("main ol[class*=list] > li")].map((li) => ({
    slug: li.id,
    company: li.querySelector("h3").textContent.trim(),
    role: li.querySelector("p").textContent.trim(),
    period: li.querySelectorAll("p")[1].textContent.trim(),
  }))`);
  for (const role of roles) {
    const named = bars.find((b) => b.href === `/${locale}/career/${role.slug}`)?.name ?? "";
    t.ok(
      named.startsWith(role.company) && named.includes(role.role) && named.includes(role.period),
      `${role.slug}: a barra se anuncia com empresa, cargo e período`,
      named,
    );
  }
  const at = (slug) => bars.find((b) => b.href.endsWith(`/${slug}`));
  const [collect, seven] = [at("collectprime"), at("sevencred")];
  t.ok(
    collect && seven && collect.top !== seven.top && seven.left < collect.right && seven.right > collect.left,
    "duas experiências no mesmo período, uma sobre a outra",
  );
  const [content, box] = await page.evaluate(noSideways);
  t.ok(content <= box, "a página não rola na horizontal", `${content}px em ${box}`);

  /* Apontar uma acende a outra. */
  await page.hover(card(locale, "nectar-crm"));
  await sleep(100);
  t.ok(await page.evaluate(`!!document.querySelector('[data-timeline] [data-experience="nectar-crm"][data-lit]')`), "apontar o card acende a barra");
  await page.hover(bar(locale, "sevencred"));
  await sleep(100);
  t.ok(await page.evaluate(`!!document.querySelector('ol[class*=list] [data-experience="sevencred"][data-lit]')`), "apontar a barra acende o card");
  t.equal(page.errors, [], "nenhum erro no console");
}

/**
 * A janela (verificações 13, 14 e 15): abre com o endereço da experiência sem
 * tirar a lista do lugar, as setas trocam de experiência e param na mais
 * antiga, `Esc` e voltar fecham e devolvem o foco, avançar reabre, e o
 * endereço recarregado é a página, com o mesmo conteúdo.
 */
async function careerWindow(page, t, { motion }) {
  const locale = "pt-BR";
  await site(page, `/${locale}/career`, { motion });
  await page.evaluate(`${$(card(locale, "nectar-crm"))}.scrollIntoView({ block: "center", behavior: "instant" })`);
  await sleep(200);
  const before = await page.evaluate(scrolled);
  t.ok(before > 0, "a lista rolada até a experiência", `${before}`);
  await page.evaluate(`window.__sameDocument = true`);

  await page.click(card(locale, "nectar-crm"));
  await page.waitFor(`!!document.querySelector("dialog[open] h2")`, "a janela", 8000);
  await sleep(400);
  t.equal(await page.evaluate(address), `/${locale}/career/nectar-crm`, "a janela tem o endereço da experiência");
  t.equal(await page.evaluate(windowTitle), "Nectar CRM", "a experiência abre em janela");
  t.equal(await page.evaluate(scrolled), before, "e a lista fica onde estava");
  const inWindow = await page.evaluate(`document.querySelector("dialog[open]").innerText`);

  await page.press("ArrowRight");
  await page.waitFor(`${windowTitle} === "Sevencred"`, "a seguinte", 3000).catch(() => {});
  t.equal(await page.evaluate(windowTitle), "Sevencred", "a seta leva à mais antiga");
  t.equal(await page.evaluate(address), `/${locale}/career/sevencred`, "e troca o endereço");
  await steady(page, "dialog[open] button[aria-keyshortcuts=ArrowLeft]");
  await page.click("dialog[open] button[aria-keyshortcuts=ArrowLeft]");
  await page.waitFor(`${windowTitle} === "Nectar CRM"`, "a anterior", 3000).catch(() => {});
  t.equal(await page.evaluate(windowTitle), "Nectar CRM", "o botão leva à mais recente");
  t.ok(
    await page.evaluate(`document.querySelector("dialog[open]").contains(document.activeElement) && document.activeElement.matches("button[aria-keyshortcuts=ArrowLeft]")`),
    "o foco fica no botão",
  );
  for (let i = 0; i < EXPERIENCES.length; i++) await page.press("ArrowRight");
  await sleep(300);
  t.equal(await page.evaluate(address), `/${locale}/career/collectgram-jr`, "as setas chegam à mais antiga");
  t.equal(
    await page.evaluate(`document.querySelector("dialog[open] button[aria-keyshortcuts=ArrowRight]").getAttribute("aria-disabled")`),
    "true",
    "na mais antiga, avançar aparece desligado",
  );
  await page.click("dialog[open] button[aria-keyshortcuts=ArrowRight]");
  await page.press("ArrowRight");
  await sleep(300);
  t.equal(await page.evaluate(address), `/${locale}/career/collectgram-jr`, "e não faz nada");

  await page.press("Escape");
  await page.waitFor(`!document.querySelector("dialog[open]")`, "a janela fechar", 3000).catch(() => {});
  await page.waitFor(`location.pathname === "/${locale}/career"`, "a lista", 3000).catch(() => {});
  t.equal(await page.evaluate(address), `/${locale}/career`, "Esc fecha e volta ao endereço da lista");
  t.equal(await page.evaluate(scrolled), before, "com a lista onde estava");
  t.ok(await page.evaluate(`document.activeElement === ${$(card(locale, "nectar-crm"))}`), "e o foco em quem abriu");

  await page.click(card(locale, "nectar-crm"));
  await page.waitFor(`!!document.querySelector("dialog[open] h2")`, "a janela", 8000);
  await page.back();
  await page.waitFor(`!document.querySelector("dialog[open]")`, "a janela fechar", 3000).catch(() => {});
  await sleep(300);
  t.equal(await page.evaluate(address), `/${locale}/career`, "voltar do navegador fecha a janela");
  t.equal(await page.evaluate(scrolled), before, "e a lista continua na mesma posição");
  await page.call("Page.navigateToHistoryEntry", {
    entryId: await page.call("Page.getNavigationHistory").then(({ currentIndex, entries }) => entries[currentIndex + 1].id),
  });
  await page.waitFor(`!!document.querySelector("dialog[open] h2")`, "a janela de novo", 3000).catch(() => {});
  t.equal(await page.evaluate(windowTitle), "Nectar CRM", "avançar reabre a janela");
  t.ok(await page.evaluate(`window.__sameDocument === true`), "tudo sem recarregar o documento");

  /* O endereço da janela, aberto por outra pessoa ou recarregado, é a página. */
  await page.reload();
  await page.waitFor(HYDRATED, "a página responder");
  t.equal(await page.evaluate(`document.querySelector("dialog[open]")`), null, "recarregar mostra a página, sem janela");
  t.equal(await page.evaluate(text("main h1")), "Nectar CRM", "com a experiência no título");
  const onPage = await page.evaluate(`document.querySelector("main article").innerText`);
  const lines = inWindow.split("\n").map((line) => line.trim()).filter((line) => line.length > 30);
  t.ok(lines.length > 8 && lines.every((line) => onPage.includes(line)), "e o mesmo conteúdo da janela", `${lines.filter((l) => !onPage.includes(l)).join(" | ")}`);
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Pelo teclado: Tab até uma barra, Enter abre a janela, Esc devolve o foco à barra. */
async function careerKeyboard(page, t) {
  await site(page, "/en/career", { motion: "reduce" });
  const target = bar("en", "nectar-crm");
  for (let i = 0; i < 80 && !(await page.evaluate(`document.activeElement === ${$(target)}`)); i++) await page.press("Tab");
  t.ok(await page.evaluate(`document.activeElement === ${$(target)}`), "o Tab chega à barra");
  t.ok(await page.evaluate(`!!document.querySelector('ol[class*=list] [data-experience="nectar-crm"][data-lit]')`), "e o foco nela acende o card");
  await page.press("Enter");
  await page.waitFor(`!!document.querySelector("dialog[open] h2")`, "a janela", 8000).catch(() => {});
  t.equal(await page.evaluate(windowTitle), "Nectar CRM", "Enter abre a janela");
  await page.press("Escape");
  await page.waitFor(`!document.querySelector("dialog[open]")`, "a janela fechar", 3000).catch(() => {});
  t.ok(await page.evaluate(`document.activeElement === ${$(target)}`), "Esc devolve o foco à barra");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Sem JavaScript, cada experiência é o link da sua página. */
async function careerWithoutScript(page, t) {
  await page.call("Emulation.setScriptExecutionDisabled", { value: true });
  await page.open("/pt-BR/career");
  t.equal(await page.evaluate(`document.querySelectorAll("main ol[class*=list] > li").length`), EXPERIENCES.length, "a lista vem do servidor");
  await page.evaluate(`${$(card("pt-BR", "sevencred"))}.click()`);
  await page.waitFor(`location.pathname === "/pt-BR/career/sevencred" && document.readyState === "complete"`, "a página", 8000).catch(() => {});
  t.equal(await page.evaluate(text("main h1")), "Sevencred", "o card leva à página da experiência");
  t.ok(await page.evaluate(visible(`main nav a[href="/pt-BR/career"]`)), "com o caminho de volta à carreira");
}

async function careerMissing(page, t) {
  for (const [locale, title] of [["en", "This role is not here"], ["pt-BR", "Esta função não está aqui"]]) {
    const path = `/${locale}/career/no-such-role`;
    t.equal((await fetch(`${BASE}${path}`)).status, 404, `${locale}: responde 404`);
    await page.call("Page.navigate", { url: `${BASE}${path}` });
    await page.waitFor(`document.querySelector("main h1")?.textContent === ${js(title)}`, "o título", 8000).catch(() => {});
    t.equal(await page.evaluate(text("main h1")), title, `${locale}: diz que a experiência não está aqui`);
    t.ok(await page.evaluate(visible(`main a[href="/${locale}/career"]`)), `${locale}: e oferece a carreira`);
  }
}

/* ── resumo ──────────────────────────────────────────────────────────────── */

/** Cargo, o que procura e o CV sem rolar, e o resto do resumo (verificação 100). */
async function summaryAtAGlance(page, t, { locale, width }) {
  await site(page, `/${locale}/summary`);
  const desktop = width >= 980;
  const seen = (selector) => `(() => { const r = ${$(selector)}?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight; })()`;
  t.equal(await page.evaluate(`document.querySelectorAll("h1").length`), 1, "um único h1");
  t.equal(await page.evaluate(`document.querySelectorAll("main dl > div").length`), 9, "nove fatos");
  if (desktop) {
    t.ok(await page.evaluate(seen(`main dl > [data-fact=role] dd`)), "no desktop, o cargo sem rolar");
    t.ok(await page.evaluate(seen(`main dl > [data-fact=seeking] dd`)), "o que procura, sem rolar");
    t.ok(await page.evaluate(seen(`main a[href="/cv/marco-filho.pdf"]`)), "e o CV, sem rolar");
  }
  t.equal(await page.evaluate(`document.querySelectorAll("section[aria-labelledby=summary-deliveries] li").length`), 5, "cinco entregas");
  t.equal(await page.evaluate(`document.querySelectorAll("section[aria-labelledby=summary-experiences] li").length`), 3, "as três últimas experiências");
  t.ok((await page.evaluate(`document.querySelectorAll("section[aria-labelledby=summary-cases] li").length`)) >= 1, "e os casos");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Copiar em texto simples, com os contatos; bloqueado, o aviso e o texto selecionado (verificação 101). */
async function summaryCopy(page, t) {
  await site(page, "/pt-BR/summary");
  /* O que vai para a área de transferência, sem precisar de permissão para lê-la. */
  await page.evaluate(`(() => {
    const write = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = (text) => { window.__copied = text; return write(text); };
  })()`);
  const copy = "main button[class*=copy]";
  await page.click(copy);
  await page.waitFor(`!!document.querySelector("main [role=status] [data-tone=ok]")`, "o aviso", 3000).catch(() => {});
  t.ok(await page.evaluate(`!!document.querySelector("main [role=status] [data-tone=ok]")`), "copiar avisa que copiou");
  const copied = (await page.evaluate(`window.__copied ?? ""`)) || "nada copiado";
  t.ok(
    copied.startsWith("Marco Filho — ") && copied.includes("Cargo: ") && copied.includes("Procura: ") && copied.includes("contact@maarkn.dev") &&
      copied.includes("https://maarkn.dev/pt-BR/summary") && copied.includes("https://maarkn.dev/cv/marco-filho.pdf"),
    "o texto, no idioma da página, com os contatos",
    copied.slice(0, 120),
  );
  t.ok(!/<[a-z]/i.test(copied), "sem marcação");

  await page.evaluate(`navigator.clipboard.writeText = () => Promise.reject(new DOMException("blocked", "NotAllowedError"))`);
  await page.click(copy);
  await page.waitFor(`!!document.querySelector("main [role=status] [data-tone=warn] textarea")`, "o aviso de falha", 3000).catch(() => {});
  const failed = await page.evaluate(`(() => {
    const area = document.querySelector("main [role=status] [data-tone=warn] textarea");
    return area && { focused: document.activeElement === area, all: area.selectionStart === 0 && area.selectionEnd === area.value.length, text: area.value };
  })()`);
  t.ok(failed?.focused && failed.all, "bloqueada, avisa e deixa o texto selecionado");
  t.equal(failed?.text, copied, "o mesmo texto");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Na impressão, uma folha A4, sem o topo nem os botões (verificação 102). */
async function summaryPrint(page, t) {
  for (const locale of ["pt-BR", "en"]) {
    await site(page, `/${locale}/summary`, { theme: "dracula" });
    const { data } = await page.call("Page.printToPDF", { preferCSSPageSize: true, printBackground: false });
    const pdf = Buffer.from(data, "base64").toString("latin1");
    const pages = (pdf.match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    t.equal(pages, 1, `${locale}: uma folha`);
    await page.call("Emulation.setEmulatedMedia", { media: "print" });
    const shown = await page.evaluate(`({
      top: [...document.querySelectorAll(".site-island")].some((el) => el.checkVisibility()),
      buttons: [...document.querySelectorAll("main a[class*=control], main button")].some((el) => el.checkVisibility()),
      ink: getComputedStyle(document.querySelector("main dd")).color,
    })`);
    await page.call("Emulation.setEmulatedMedia", { media: "" });
    t.equal(shown, { top: false, buttons: false, ink: "rgb(0, 0, 0)" }, `${locale}: sem o topo nem os botões, em tinta preta`);
  }
}

/** Sem JavaScript, o resumo está todo lá; copiar, que não responderia, não aparece. */
async function summaryWithoutScript(page, t) {
  await page.call("Emulation.setScriptExecutionDisabled", { value: true });
  await page.open("/pt-BR/summary");
  t.equal(await page.evaluate(`document.querySelectorAll("main dl > div").length`), 9, "os fatos vêm do servidor");
  t.ok(!(await page.evaluate(visible("main button"))), "copiar não aparece");
  t.ok(await page.evaluate(visible(`main a[href="/cv/marco-filho.pdf"]`)), "o CV, sim");
}

/** A abertura da home leva ao resumo, também sem JavaScript (verificação 103). */
async function summaryFromHome(page, t) {
  for (const locale of ["pt-BR", "en"]) {
    await page.call("Emulation.setScriptExecutionDisabled", { value: true });
    await page.open(`/${locale}`);
    const link = `main section[aria-labelledby=opening-title] a[href="/${locale}/summary"]`;
    t.ok(await page.evaluate(visible(link)), `${locale}: sem JavaScript, a abertura mostra o caminho para o resumo`);
    await page.evaluate(`${$(link)}.click()`);
    await page.waitFor(`location.pathname === "/${locale}/summary" && document.readyState === "complete"`, "o resumo", 8000).catch(() => {});
    t.equal(await page.evaluate(`location.pathname`), `/${locale}/summary`, `${locale}: e ele leva ao resumo no idioma da página`);
    await page.call("Emulation.setScriptExecutionDisabled", { value: false });
  }
}

/* ── notas ───────────────────────────────────────────────────────────────── */

/** A lista e a leitura de uma nota escrita em outro idioma (verificação 104). */
async function notes(page, t) {
  await site(page, "/pt-BR/blog");
  const list = await page.evaluate(`[...document.querySelectorAll("main ol > li")].map((li) => ({
    title: li.querySelector("h2")?.textContent.trim(),
    titleLang: li.querySelector("h2")?.getAttribute("lang"),
    date: li.querySelector("time")?.getAttribute("datetime"),
    meta: li.querySelector("ul")?.textContent ?? "",
    href: li.querySelector("h2 a")?.getAttribute("href"),
  }))`);
  t.ok(list.length >= 1, "a lista tem notas", `${list.length}`);
  const dates = list.map((note) => note.date);
  t.equal(dates, [...dates].sort().reverse(), "da mais recente à mais antiga");
  t.ok(list.every((note) => note.meta.includes("min de leitura") && note.date), "cada uma com a data e o tempo de leitura");
  t.ok(list.every((note) => note.titleLang === "en" && note.meta.includes("Em inglês")), "a nota em inglês é marcada, e a lista avisa");

  const post = "/pt-BR/blog/shipping-with-three-themes";
  await site(page, post);
  const read = await page.evaluate(`({
    h1: document.querySelector("main h1").getAttribute("lang"),
    body: document.querySelector("main [class*=prose]").getAttribute("lang"),
    code: document.querySelector("main [class*=prose] pre")?.tabIndex,
    back: !!document.querySelector('main nav a[href="/pt-BR/blog"]'),
  })`);
  t.equal(read, { h1: "en", body: "en", code: 0, back: true }, "a leitura marca o idioma da nota, o código é alcançável e há o caminho de volta");
  /* Um bloco de código largo: só ele rola na horizontal. */
  await page.evaluate(`document.querySelector("main [class*=prose] pre code").textContent += "\\n" + "x".repeat(400)`);
  const wide = await page.evaluate(`(() => {
    const pre = document.querySelector("main [class*=prose] pre");
    return { block: pre.scrollWidth > pre.clientWidth, page: document.documentElement.scrollWidth <= document.documentElement.clientWidth };
  })()`);
  t.equal(wide, { block: true, page: true }, "código largo: só o bloco rola na horizontal");
  t.equal(page.errors, [], "nenhum erro no console");
}

async function notesMissing(page, t) {
  for (const [locale, title] of [["en", "This note is not here"], ["pt-BR", "Esta nota não está aqui"]]) {
    const path = `/${locale}/blog/no-such-note`;
    t.equal((await fetch(`${BASE}${path}`)).status, 404, `${locale}: responde 404`);
    await page.call("Page.navigate", { url: `${BASE}${path}` });
    await page.waitFor(`document.querySelector("main h1")?.textContent === ${js(title)}`, "o título", 8000).catch(() => {});
    t.equal(await page.evaluate(text("main h1")), title, `${locale}: diz que a nota não está aqui`);
    t.ok(await page.evaluate(visible(`main a[href="/${locale}/blog"]`)), `${locale}: e oferece a lista`);
  }
}

/* ── links ───────────────────────────────────────────────────────────────── */

/** Os seis canais e a disponibilidade, sem foto, cada alvo com 44 px (verificação 105). */
async function links(page, t, { width }) {
  await site(page, "/pt-BR/links");
  const found = await page.evaluate(`({
    channels: [...document.querySelectorAll("main ul a")].map((a) => ({ href: a.getAttribute("href"), height: Math.round(a.getBoundingClientRect().height) })),
    images: document.querySelectorAll("main img").length,
    available: [...document.querySelectorAll("main p")].some((p) => p.textContent.includes("Aberto a novas oportunidades")),
  })`);
  t.equal(found.channels.length, 6, "seis canais");
  t.ok(found.channels.some((c) => c.href.startsWith("mailto:")) && found.channels.some((c) => c.href === "/cv/marco-filho.pdf"), "e-mail e CV entre eles");
  t.ok(found.channels.every((c) => c.height >= 44), `cada um com 44 px de alvo em ${width} px`, found.channels.map((c) => c.height).join(", "));
  t.equal(found.images, 0, "sem fotografia");
  t.ok(found.available, "com a disponibilidade");
  const [content, box] = await page.evaluate(noSideways);
  t.ok(content <= box, `sem rolagem horizontal em ${width} px`, `${content}px em ${box}`);
}

/* ── a aparência, nos três temas ─────────────────────────────────────────── */

/**
 * axe, contraste contra os pixels de trás e nenhuma rolagem horizontal, em cada
 * página e na janela (verificação 106).
 */
async function look(page, t, { theme, width }) {
  const paths = ["/pt-BR/career", "/en/career/nectar-crm", "/pt-BR/summary", "/en/summary", "/pt-BR/blog", "/pt-BR/blog/voip-from-scratch", "/en/links"];
  for (const path of paths) {
    const label = `${theme}, ${path}`;
    await site(page, path, { theme, motion: "reduce" });
    await page.hover({ x: 2, y: 2 });
    await sleep(200);
    await axe(page, t, label);
    const [content, box] = await page.evaluate(noSideways);
    t.ok(content <= box, `${label}: sem rolagem horizontal em ${width} px`, `${content}px em ${box}`);
    await page.evaluate(`(() => {
      for (const el of document.querySelectorAll("body *")) {
        if (!el.closest("main") && getComputedStyle(el).position === "fixed") el.style.visibility = "hidden";
      }
    })()`);
    await measureContrast(page, t, label, "main", 10, { full: true });
  }

  await site(page, "/pt-BR/career", { theme, motion: "reduce" });
  await page.click(card("pt-BR", "nectar-crm"));
  await page.waitFor(`!!document.querySelector("dialog[open] h2")`, "a janela", 8000);
  await sleep(300);
  await axe(page, t, `${theme}, a janela`);
  await measureContrast(page, t, `${theme}, a janela`, "dialog[open]", 10);
  t.equal(page.errors, [], "nenhum erro no console");
}

export function pageCases({ width }) {
  return [
    ...["en", "pt-BR"].map((locale) => ({ name: `career:${locale}`, run: (page, t) => panorama(page, t, locale) })),
    { name: "career:janela", run: (page, t) => careerWindow(page, t, { motion: "no-preference" }) },
    { name: "career:janela · movimento reduzido", run: (page, t) => careerWindow(page, t, { motion: "reduce" }) },
    { name: "career:teclado", run: careerKeyboard },
    { name: "career:sem JavaScript", run: careerWithoutScript },
    { name: "career:404", run: careerMissing },
    ...["pt-BR", "en"].map((locale) => ({ name: `summary:${locale}`, run: (page, t) => summaryAtAGlance(page, t, { locale, width }) })),
    { name: "summary:copiar", run: summaryCopy },
    { name: "summary:impressão", run: summaryPrint },
    { name: "summary:sem JavaScript", run: summaryWithoutScript },
    { name: "summary:da home", run: summaryFromHome },
    { name: "notes:leitura", run: notes },
    { name: "notes:404", run: notesMissing },
    { name: "links:canais", run: (page, t) => links(page, t, { width }) },
    ...THEMES.map((theme) => ({ name: `pages:${theme}`, run: (page, t) => look(page, t, { theme, width }) })),
  ];
}
