/**
 * Casos da identidade e da indexação em scripts/e2e-site.mjs
 * (`rebrand-12-cutover`, `n1-redesign`): a cor da barra do navegador no site e
 * na Versão CLI, o título e os ícones, a imagem de compartilhamento de cada página, o
 * sitemap, o endereço canônico, o `hreflang`, os dados estruturados e os
 * endereços antigos.
 *
 * O que o buscador e a rede social leem é o HTML, sem JavaScript: esses casos
 * pedem a página como um robô a pede (`CRAWLER`), e leem só o `<head>`. A cor
 * da barra e o `h1` se medem no navegador, com a página hidratada.
 */
import { readFileSync } from "node:fs";
import { address, arrive, ready, site } from "./e2e-chrome.mjs";

const LOCALES = ["en", "pt-BR"];
/** O endereço que o site declara de si (`SITE_URL` em src/lib/seo.ts). */
const ORIGIN = "https://maarkn.dev";
const OG_LOCALE = { en: "en_US", "pt-BR": "pt_BR" };
/** O Googlebot recebe o `<head>` inteiro antes do corpo; a prévia de uma rede social também. */
const CRAWLER = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

const read = (locale) => JSON.parse(readFileSync(new URL(`../src/dictionaries/${locale}.json`, import.meta.url), "utf8"));
const DICT = { en: read("en"), "pt-BR": read("pt-BR") };

/* ── HTML sem navegador ──────────────────────────────────────────────────── */

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', "#x27": "'", "#39": "'" };
const decode = (value) => value.replace(/&(amp|lt|gt|quot|#x27|#39);/g, (_, name) => ENTITIES[name]);

/** Os atributos de cada `<name …>` do trecho. */
const tags = (html, name) =>
  [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "gi"))].map(([tag]) =>
    Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, k, v]) => [k.toLowerCase(), decode(v)])),
  );

const meta = (head, key) =>
  tags(head, "meta").filter((m) => m.property === key || m.name === key).map((m) => m.content);

async function get(base, path, init = {}) {
  const response = await fetch(`${base}${path}`, { redirect: "manual", ...init });
  return response;
}

/** Largura e altura de um PNG, do bloco IHDR. */
function pngSize(bytes) {
  if (bytes.subarray(1, 4).toString() !== "PNG") return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** O endereço local de um endereço absoluto do site. */
const local = (url) => url.replace(ORIGIN, "");

/* ── a barra do navegador ────────────────────────────────────────────────── */

/**
 * A cor que o navegador dá à barra (a primeira `theme-color` cuja mídia vale) e
 * a de um token num elemento (no site, `--deep-2` no topo do N1; na Versão
 * CLI, `--bg` no documento), as duas como o navegador as resolve.
 */
const BAR = (pageSelector, token = "--bg") => `(() => {
  const resolve = (parent, color) => {
    const probe = document.createElement("i");
    probe.style.color = color;
    parent.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  };
  const meta = [...document.querySelectorAll('meta[name="theme-color"]')].find((m) => !m.media || matchMedia(m.media).matches);
  const el = document.querySelector(${JSON.stringify(pageSelector)});
  return { bar: meta ? resolve(document.body, meta.content) : null, page: el ? resolve(el, "var(${token})") : null };
})()`;

const theme = `document.documentElement.dataset.siteTheme`;

/** Um tema do site antigo guardado no navegador, como o de quem visitou antes do N1. */
const oldTheme = (saved) => `localStorage.setItem("maarkn-site-theme", ${JSON.stringify(saved)});`;

/**
 * O site tem um visual só (N1): a barra é a cor do topo, `--deep-2`, em toda
 * página, qualquer que seja o tema antigo salvo (que o site não lê mais).
 */
async function barOfN1(page, t) {
  for (const [path, saved] of [["/pt-BR", "dusk"], ["/en/projects", "light"], ["/pt-BR/career", "dracula"]]) {
    await site(page, path, { before: oldTheme(saved) });
    const { bar, page: top } = await page.evaluate(BAR("header.n1-root", "--deep-2"));
    t.ok(bar && bar === top, `${path}: a barra tem a cor do topo`, `barra ${bar}, topo ${top}`);
    t.equal(await page.evaluate(theme), undefined, `${path}: o tema antigo salvo (${saved}) não chega ao site`);
  }
  t.equal(await page.evaluate(`document.querySelectorAll("meta[data-theme-color]").length`), 1, "uma só cor dos scripts");
  t.equal(page.errors, [], "nenhum erro no console");
}

async function barOnCli(page, t) {
  const CLI = "rgb(40, 42, 54)"; // --bg das duas paletas (globals.css)
  await site(page, "/en/projects", { before: oldTheme("light") });
  await page.click('footer a[href="/en/terminal"]');
  await page.waitFor(`location.pathname === "/en/terminal" && document.activeElement?.id === "cmd"`, "a Versão CLI", 8000);
  let { bar, page: bg } = await page.evaluate(BAR("body"));
  t.equal(bar, CLI, "pelo rodapé, a barra tem a cor da Versão CLI");
  t.equal(bg, CLI, "que é a do fundo dela");

  await page.click("header a");
  await arrive(page, "/en/projects");
  ({ bar, page: bg } = await page.evaluate(BAR("header.n1-root", "--deep-2")));
  t.ok(bar && bar === bg, "na volta, a do topo do N1", `barra ${bar}, topo ${bg}`);

  for (const palette of ["soft", "classic"]) {
    await page.evaluate(`localStorage.setItem("maarkn-theme", ${JSON.stringify(palette)})`);
    await page.open("/pt-BR/terminal");
    t.equal((await page.evaluate(BAR("body"))).bar, CLI, `carregada direto, na paleta ${palette}`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── título e ícones ─────────────────────────────────────────────────────── */

async function titleAndIcons(page, t, base) {
  for (const locale of LOCALES) {
    await page.open(`/${locale}`);
    t.equal(await page.evaluate(`document.title`), DICT[locale].site.meta.title, `/${locale}: o título traz nome e cargo`);
    t.equal(await page.evaluate(`document.documentElement.lang`), locale, `/${locale}: no idioma da rota`);
  }

  const icons = await page.evaluate(
    `[...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')].map((l) => l.getAttribute("href"))`,
  );
  t.ok(icons.some((href) => href.endsWith(".svg")), "há o ícone vetorial", icons.join(", "));
  t.ok(icons.some((href) => href.includes("apple-touch-icon")), "e o da tela de início do iPhone");
  for (const href of icons) {
    const response = await get(base, href);
    t.ok(
      response.status === 200 && /^image\//.test(response.headers.get("content-type") ?? ""),
      `${href} responde com uma imagem`,
      `${response.status} ${response.headers.get("content-type")}`,
    );
  }

  const href = await page.evaluate(`document.querySelector('link[rel="manifest"]')?.getAttribute("href")`);
  t.ok(href, "a página aponta o manifest");
  const manifest = await (await get(base, href)).json();
  t.equal(manifest.start_url, "/", "o app instalado abre onde o idioma é escolhido");
  t.ok(manifest.icons.some((icon) => icon.purpose === "maskable"), "com um ícone que a tela de início pode recortar");
  for (const icon of manifest.icons) {
    const response = await get(base, icon.src);
    t.equal(response.status, 200, `${icon.src} existe`);
  }
}

/* ── sitemap e robots ────────────────────────────────────────────────────── */

async function urls(base) {
  const xml = await (await get(base, "/sitemap.xml")).text();
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, block]) => ({
    loc: block.match(/<loc>([^<]*)<\/loc>/)?.[1],
    alternates: Object.fromEntries(
      [...block.matchAll(/<xhtml:link[^>]*hreflang="([^"]*)"[^>]*href="([^"]*)"/g)].map(([, lang, url]) => [lang, url]),
    ),
    lastmod: block.match(/<lastmod>([^<]*)<\/lastmod>/)?.[1],
    rest: /<changefreq>|<priority>/.test(block),
  }));
}

async function sitemap(page, t, base) {
  const list = await urls(base);
  const locs = list.map((u) => u.loc);
  t.ok(list.length > 20, "o sitemap lista as páginas", `${list.length} endereços`);
  for (const locale of LOCALES) {
    for (const path of ["", "/projects", "/career", "/summary", "/blog", "/links"]) {
      t.ok(locs.includes(`${ORIGIN}/${locale}${path}`), `lista /${locale}${path}`);
    }
  }
  t.equal(locs.filter((loc) => /\/chat|\/terminal/.test(loc)), [], "sem /chat e sem a Versão CLI");
  t.equal(
    list.filter((u) => !u.alternates.en || !u.alternates["pt-BR"]).map((u) => u.loc),
    [],
    "cada endereço com o hreflang dos dois idiomas",
  );
  t.equal(
    list.filter((u) => u.alternates["x-default"] !== u.alternates.en).map((u) => u.loc),
    [],
    "e o x-default em inglês, como as páginas declaram",
  );

  /* `lastmod` só onde uma data cobre a página inteira (um projeto, uma nota):
     a home, as listagens, a carreira, o resumo e os links não têm, e a hora em
     que o sitemap é gerado diria que tudo mudou a cada hora. */
  const undated = LOCALES.flatMap((locale) =>
    ["", "/projects", "/career", "/summary", "/blog", "/links"].map((p) => `${ORIGIN}/${locale}${p}`),
  );
  t.equal(
    list.filter((u) => undated.includes(u.loc) && u.lastmod).map((u) => u.loc),
    [],
    "home, listagens, carreira, resumo e links sem lastmod",
  );
  t.equal(
    list.filter((u) => u.lastmod && Number.isNaN(Date.parse(u.lastmod))).map((u) => `${u.loc} ${u.lastmod}`),
    [],
    "cada lastmod é uma data",
  );
  t.equal(list.filter((u) => u.rest).map((u) => u.loc), [], "sem changefreq nem priority, que o Google ignora");

  /* Todo endereço do sitemap abre: projetos, experiências e notas incluídos. */
  const broken = [];
  for (const loc of locs) {
    const response = await get(base, local(loc));
    if (response.status !== 200) broken.push(`${local(loc)} ${response.status}`);
  }
  t.equal(broken, [], `os ${locs.length} endereços respondem 200`);

  const robots = await (await get(base, "/robots.txt")).text();
  t.ok(robots.includes(`Sitemap: ${ORIGIN}/sitemap.xml`), "o robots.txt aponta o sitemap");
  t.ok(/Disallow: \/admin/.test(robots), "e fecha o backoffice");
}

/* ── cada página ─────────────────────────────────────────────────────────── */

/** Uma página de cada tipo, nos dois idiomas, com o projeto e a nota que o sitemap lista. */
async function pages(base) {
  const locs = (await urls(base)).map((u) => local(u.loc));
  const first = (prefix) => locs.find((loc) => loc.startsWith(`/en${prefix}/`))?.slice(3);
  const paths = ["", "/projects", first("/projects"), "/career", "/career/nectar-crm", "/summary", "/blog", first("/blog"), "/links", "/terminal"];
  return LOCALES.flatMap((locale) => paths.map((path) => ({ locale, path })));
}

async function everyPage(page, t, base) {
  const personImages = new Set();
  for (const { locale, path } of await pages(base)) {
    const at = `/${locale}${path}`;
    const response = await get(base, at, { headers: { "user-agent": CRAWLER } });
    t.equal(response.status, 200, `${at}: responde`);
    const html = await response.text();
    const head = html.split("</head>")[0];
    const canonical = tags(head, "link").filter((l) => l.rel === "canonical").map((l) => l.href);
    t.equal(canonical, [`${ORIGIN}${at}`], `${at}: um endereço canônico, o próprio`);
    const alternates = Object.fromEntries(
      tags(head, "link").filter((l) => l.rel === "alternate" && l.hreflang).map((l) => [l.hreflang, l.href]),
    );
    t.equal(
      alternates,
      { en: `${ORIGIN}/en${path}`, "pt-BR": `${ORIGIN}/pt-BR${path}`, "x-default": `${ORIGIN}/en${path}` },
      `${at}: hreflang dos dois idiomas e o padrão`,
    );
    t.equal(tags(html, "html")[0]?.lang, locale, `${at}: o documento no idioma da rota`);
    t.ok(!meta(head, "robots").some((value) => /noindex/.test(value)), `${at}: indexável`);

    t.equal(meta(head, "og:url"), [`${ORIGIN}${at}`], `${at}: a prévia aponta a própria página`);
    t.equal(meta(head, "og:locale"), [OG_LOCALE[locale]], `${at}: a prévia no idioma da rota`);
    t.ok(meta(head, "og:title")[0], `${at}: a prévia tem título`);
    t.equal(meta(head, "twitter:card"), ["summary_large_image"], `${at}: cartão grande no X`);
    const [image] = meta(head, "og:image");
    const [alt] = meta(head, "og:image:alt");
    t.ok(image?.startsWith(`${ORIGIN}${at}`), `${at}: a imagem é da página`, image);
    t.ok(alt?.endsWith("maarkn.dev"), `${at}: a imagem tem texto alternativo`, alt);
    t.equal(meta(head, "twitter:image"), [image], `${at}: a mesma imagem no X`);
    if (image) {
      const png = await get(base, local(image));
      const size = pngSize(Buffer.from(await png.arrayBuffer()));
      t.equal(size, { width: 1200, height: 630 }, `${at}: a imagem tem 1200×630`);
    }

    /* No começo do corpo (src/app/[lang]/layout.tsx): o buscador lê os dois. */
    const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(([, json]) =>
      JSON.parse(json),
    );
    const person = ld.find((item) => item["@type"] === "Person");
    t.ok(ld.some((item) => item["@type"] === "WebSite"), `${at}: dados estruturados do site`);
    t.equal(person?.jobTitle, DICT[locale].site.meta.jobTitle, `${at}: e da pessoa, no idioma da rota`);
    /* A imagem da pessoa é o único endereço de imagem escrito à mão (src/lib/seo.ts):
       o card da home. O das outras páginas leva um sufixo que o Next dá ao grupo. */
    if (person?.image && !personImages.has(person.image)) {
      personImages.add(person.image);
      const png = await get(base, local(person.image));
      const size = png.status === 200 ? pngSize(Buffer.from(await png.arrayBuffer())) : null;
      t.equal(size, { width: 1200, height: 630 }, `${at}: a imagem da pessoa, ${local(person.image)}, abre com 1200×630`);
    }
    t.ok(
      ld.every((item) => item["@context"] === "https://schema.org"),
      `${at}: no vocabulário do schema.org`,
    );

    await page.open(at);
    if (path === "") await ready(page);
    t.equal(await page.evaluate(`document.querySelectorAll("h1").length`), 1, `${at}: um único h1`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

/* ── endereços antigos ───────────────────────────────────────────────────── */

/**
 * O que já circulou antes do rebranding continua chegando: a raiz e os
 * endereços sem idioma, os comandos na home, o chat, os filtros dos projetos.
 * Projetos, experiências e notas têm os mesmos endereços (o sitemap os abre
 * todos, em `indexação:sitemap`); as âncoras se medem no navegador, em
 * `home:endereços antigos` e `career-anchor:`.
 */
async function oldAddresses(page, t, base) {
  const redirects = [
    { from: "/", lang: "pt-BR", to: "/pt-BR" },
    { from: "/", lang: "en-US", to: "/en" },
    { from: "/projects/maarkn-dev", lang: "en-US", to: "/en/projects/maarkn-dev" },
    { from: "/en?cmd=projects", to: "/en/terminal?cmd=projects" },
    { from: "/pt-BR?cmd=whoami;skills", to: "/pt-BR/terminal?cmd=whoami%3Bskills" },
    { from: "/en/chat", to: "/en?ask" },
    { from: "/pt-BR/chat", to: "/pt-BR?ask" },
  ];
  for (const { from, lang, to } of redirects) {
    const response = await get(base, from, lang ? { headers: { "accept-language": lang } } : {});
    const location = response.headers.get("location")?.replace(base, "");
    t.ok(
      response.status === 307 && location === to,
      `${from}${lang ? ` (${lang})` : ""} leva a ${to}, sem ficar no cache`,
      `${response.status} ${location}`,
    );
    const final = await fetch(`${base}${to}`);
    t.equal(final.status, 200, `${to} abre`);
  }
  for (const path of ["/en/projects?cat=ai", "/pt-BR/projects?q=go", "/en/career/nectar-crm", "/pt-BR/blog"]) {
    t.equal((await get(base, path)).status, 200, `${path} abre`);
  }
  for (const path of ["/en/projects/nao-existe", "/pt-BR/career/nao-existe", "/en/blog/nao-existe"]) {
    t.equal((await get(base, path)).status, 404, `${path} responde 404`);
  }

  /* `?cmd=` no navegador: a Versão CLI executa o comando. */
  await page.beforeLoad(`try { sessionStorage.setItem("maarkn-booted", "1") } catch {}`);
  await page.open("/en?cmd=skills");
  await page.waitFor(
    `[...document.querySelectorAll("main section")].some((el) => (el.getAttribute("aria-label") || "").endsWith(" skills"))`,
    "o bloco de skills",
    8000,
  );
  t.equal(await page.evaluate(address), "/en/terminal?cmd=skills", "/en?cmd=skills executa na Versão CLI");
  t.equal(page.errors, [], "nenhum erro no console");
}

export function seoCases({ base }) {
  return [
    { name: "identidade:barra do N1", run: barOfN1 },
    { name: "identidade:barra da Versão CLI", run: barOnCli },
    { name: "identidade:título e ícones", run: (page, t) => titleAndIcons(page, t, base) },
    { name: "indexação:sitemap", run: (page, t) => sitemap(page, t, base) },
    { name: "indexação:cada página", run: (page, t) => everyPage(page, t, base) },
    { name: "endereços:antigos", run: (page, t) => oldAddresses(page, t, base) },
  ];
}
