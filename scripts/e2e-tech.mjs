/**
 * Casos dos logos de tecnologia em scripts/e2e-site.mjs
 * (`rebrand-07-tech-icons`, verificações 107 a 110 de docs/design/verificacoes.md):
 * em todo lugar onde uma tecnologia aparece, o logo vem antes do nome, desenhado
 * de verdade, na cor do texto, fora da árvore de acessibilidade, alinhado ao nome
 * e aos que não têm logo; no visual único do site (N1); sem JavaScript; e
 * servido pelo próprio site, de um arquivo com hash e cache imutável.
 */
import { measureContrast } from "./e2e-holo.mjs";
import { site } from "./e2e-chrome.mjs";

const BASE = process.env.E2E_BASE ?? "http://localhost:5050";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const js = JSON.stringify;
const $ = (selector) => `document.querySelector(${js(selector)})`;

/** Onde uma tecnologia aparece: a página, o que a contém e quantos logos, no mínimo. */
const PLACES = [
  { path: "/en", scope: "#stack", min: 8, what: "home, stack" },
  { path: "/en", scope: "#career", min: 30, what: "home, trajetória" },
  { path: "/pt-BR/projects", scope: "main ul[class*=grid]", min: 40, what: "lista de projetos" },
  { path: "/en/projects/dermatology-ai-platform", scope: "main aside", min: 5, what: "detalhe de projeto" },
  { path: "/pt-BR/career", scope: "main ol[class*=list]", min: 30, what: "carreira" },
  { path: "/en/career/nectar-crm", scope: "main article", min: 4, what: "uma experiência" },
  { path: "/en/summary", scope: "main [data-fact=stack]", min: 10, what: "resumo" },
];

/** O sprite carregou e cada logo à vista tem desenho. */
const DRAWN = (scope) => `(() => {
  const logos = [...document.querySelectorAll(${js(`${scope} svg[data-tech-logo]`)})].filter((svg) => svg.checkVisibility());
  return logos.length > 0 && logos.every((svg) => svg.querySelector("use").getBBox().width > 0);
})()`;

/** Tudo o que se sabe de cada logo em `scope`, e das listas que os contêm. */
const READ = (scope) => `(() => {
  const root = document.querySelector(${js(scope)});
  const logos = [...root.querySelectorAll("svg[data-tech-logo]")].map((svg) => {
    const name = svg.parentElement;
    const text = name.lastChild;
    const range = document.createRange();
    range.selectNodeContents(text);
    const line = range.getClientRects()[0];
    const r = svg.getBoundingClientRect();
    const s = getComputedStyle(svg);
    const visible = svg.checkVisibility();
    return {
      logo: svg.dataset.techLogo,
      name: name.textContent,
      href: svg.querySelector("use").getAttribute("href"),
      hidden: svg.getAttribute("aria-hidden"),
      first: name.firstChild === svg && text.nodeType === Node.TEXT_NODE,
      words: svg.textContent + (svg.getAttribute("aria-label") ?? "") + svg.querySelectorAll("title, desc").length,
      visible,
      drawn: visible ? svg.querySelector("use").getBBox().width > 0 : null,
      fill: s.fill,
      color: s.color,
      offset: visible && line ? Math.abs((r.top + r.bottom) / 2 - (line.top + line.bottom) / 2) : 0,
    };
  });
  /* Numa mesma fileira, o nome com logo e o nome sem ele começam na mesma altura. */
  const rows = [];
  for (const list of root.querySelectorAll("ul:has(> li svg[data-tech-logo])")) {
    const items = [...list.children].filter((li) => li.checkVisibility());
    const byRow = new Map();
    for (const li of items) {
      const text = li.querySelector("[data-tech]")?.lastChild;
      if (!text) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      const line = range.getClientRects()[0];
      if (!line) continue;
      const key = Math.round(li.getBoundingClientRect().top / 4);
      byRow.set(key, [...(byRow.get(key) ?? []), { top: line.top, logo: !!li.querySelector("svg") }]);
    }
    for (const row of byRow.values()) {
      if (row.some((item) => item.logo) && row.some((item) => !item.logo)) {
        rows.push(Math.max(...row.map((item) => item.top)) - Math.min(...row.map((item) => item.top)));
      }
    }
  }
  return { logos, rows };
})()`;

/**
 * O logo fora da árvore de acessibilidade, e cada nome lido uma vez: o que o
 * Chrome entrega ao leitor de tela, pelo CDP.
 */
async function readOnce(page, t, label, scope) {
  await page.call("Accessibility.enable");
  const lists = await page.call("Runtime.evaluate", {
    expression: `[...document.querySelectorAll(${js(`${scope} ul:has(> li svg[data-tech-logo])`)})].filter((ul) => ul.checkVisibility())`,
  });
  const { result } = await page.call("Runtime.getProperties", { objectId: lists.result.objectId, ownProperties: true });
  const elements = result.filter((p) => /^\d+$/.test(p.name)).map((p) => p.value.objectId);
  for (const objectId of elements.slice(0, 3)) {
    /* O texto de cada item, menos o que está escondido da árvore: o nome e, nos botões, os anos. */
    const names = await page.call("Runtime.callFunctionOn", {
      objectId,
      functionDeclaration: `function () {
        const out = [];
        const walker = document.createTreeWalker(this, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.data.trim() && !node.parentElement.closest("[aria-hidden=true]")) out.push(node.data.trim());
        }
        return out;
      }`,
      returnByValue: true,
    });
    const texts = await page.call("Accessibility.queryAXTree", { objectId, role: "StaticText" });
    const read = texts.nodes.filter((node) => !node.ignored).map((node) => (node.name?.value ?? "").trim());
    t.equal(read, names.result.value, `${label}: cada nome lido uma vez, e só ele`);
    for (const role of ["image", "img", "graphics-document", "graphics-symbol"]) {
      const found = await page.call("Accessibility.queryAXTree", { objectId, role });
      t.equal(found.nodes.filter((node) => !node.ignored).length, 0, `${label}: nenhum ${role} na árvore`);
    }
  }
  t.ok(elements.length > 0, `${label}: há lista de tecnologias para ler`);
}

/** Verificações 107 a 109 num lugar: desenho, posição, cor, árvore de acessibilidade. */
async function check(page, t, { scope, min, what }) {
  await page.evaluate(`${$(scope)}.scrollIntoView({ block: "center", behavior: "instant" })`);
  await page.waitFor(DRAWN(scope), `${what}: os logos desenhados`, 8000).catch(() => {});
  const { logos, rows } = await page.evaluate(READ(scope));
  t.ok(logos.length >= min, `${what}: há logos`, `${logos.length}`);
  t.equal(logos.filter((l) => l.hidden !== "true").map((l) => l.name), [], `${what}: todo logo fora da árvore de acessibilidade`);
  t.equal(logos.filter((l) => !l.first).map((l) => l.name), [], `${what}: o logo antes do nome, e o nome em texto`);
  t.equal(logos.filter((l) => l.words !== "0").map((l) => l.name), [], `${what}: o logo não diz nada`);
  t.equal(
    logos.filter((l) => !/^\/_next\/static\/media\/tech-logos\.[\w-]+\.svg#[\w-]+$/.test(l.href) || !l.href.endsWith(`#${l.logo}`)).map((l) => l.href),
    [],
    `${what}: cada logo do sprite do próprio site`,
  );
  t.equal(logos.filter((l) => l.visible && !l.drawn).map((l) => l.name), [], `${what}: cada logo à vista desenhado`);
  t.equal(logos.filter((l) => l.fill !== l.color).map((l) => `${l.name}: ${l.fill} ≠ ${l.color}`), [], `${what}: na cor do texto`);
  t.equal(logos.filter((l) => l.offset > 2).map((l) => `${l.name}: ${l.offset.toFixed(1)}px`), [], `${what}: no meio da linha do nome`);
  t.equal(rows.filter((gap) => gap > 1), [], `${what}: o nome sem logo alinhado aos outros`);
  await readOnce(page, t, what, scope);
}

/** Cada lugar onde uma tecnologia aparece (verificações 107 e 108). */
async function everywhere(page, t) {
  let path = null;
  for (const place of PLACES) {
    if (place.path !== path) {
      await site(page, place.path, { motion: "reduce" });
      path = place.path;
    }
    await check(page, t, place);
  }

  /* A janela de uma experiência, na carreira. */
  await site(page, "/pt-BR/career", { motion: "reduce" });
  await page.click(`main ol[class*=list] a[href="/pt-BR/career/nectar-crm"]`);
  await page.waitFor(`!!document.querySelector("dialog[open] h2")`, "a janela", 8000);
  await sleep(300);
  await check(page, t, { scope: "dialog[open]", min: 4, what: "a janela de uma experiência" });
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Técnicas e práticas, que não são um produto: nenhuma tem logo (TECH_LOGOS casa o nome inteiro). */
const PRACTICES = ["RAG", "SOLID", "DDD", "TDD", "Clean Architecture"];

/** O nome certo: a prática sem logo, e o nome composto com o da primeira parte (verificação 109). */
async function rightName(page, t) {
  await site(page, "/en", { motion: "reduce" });
  const practices = await page.evaluate(`[...document.querySelectorAll("#stack li, #career li")]
    .filter((li) => ${js(PRACTICES)}.includes(li.textContent.trim()))
    .map((li) => [li.textContent.trim(), li.querySelectorAll("svg[data-tech-logo]").length])`);
  t.ok(practices.length > 0, "a stack e a trajetória citam uma prática", js(practices));
  t.equal(practices.filter(([, logos]) => logos > 0), [], "nenhuma prática tem logo");

  await site(page, "/en/projects/dermatology-ai-platform", { motion: "reduce" });
  const joined = await page.evaluate(`(() => {
    const li = [...document.querySelectorAll("main aside li")].find((el) => el.textContent.startsWith("PostgreSQL"));
    return li && { name: li.textContent, logo: li.querySelector("svg")?.dataset.techLogo };
  })()`);
  t.equal(joined, { name: "PostgreSQL + pgvector", logo: "postgresql" }, "PostgreSQL + pgvector: o logo do PostgreSQL e o nome inteiro");
  t.equal(page.errors, [], "nenhum erro no console");
}

/**
 * O logo atinge 3:1 contra o que está atrás dele (verificação 108), no visual
 * único do site. As placas dos projetos são decoração (`aria-hidden`), ao lado
 * do nome: o ícone delas não é medido aqui (e2e-projects.mjs diz o porquê).
 */
async function contrast(page, t) {
  const hideFixed = `(() => {
    for (const svg of document.querySelectorAll("main [class*=plate] svg.lucide")) {
      if (svg.closest("[aria-hidden=true]")) svg.classList.remove("lucide");
    }
    for (const el of document.querySelectorAll("body *")) {
      if (!el.closest("main") && ["fixed", "sticky"].includes(getComputedStyle(el).position)) el.style.visibility = "hidden";
    }
  })()`;
  for (const { path, scope, what } of [PLACES[0], PLACES[2], PLACES[3], PLACES[6]]) {
    await site(page, path, { motion: "reduce" });
    if (scope === "#stack") {
      /* Os nomes sem logo ao lado dos que têm: o mesmo contraste. */
      await page.evaluate(`${$(scope)}.scrollIntoView({ block: "center", behavior: "instant" })`);
    }
    await page.waitFor(DRAWN(scope), `${what}: os logos desenhados`, 8000).catch(() => {});
    await page.hover({ x: 2, y: 2 });
    await sleep(150);
    await page.evaluate(hideFixed);
    await measureContrast(page, t, what, scope, 5, { full: scope !== "#stack" });
  }
  await site(page, "/pt-BR/career", { motion: "reduce" });
  await page.click(`main ol[class*=list] a[href="/pt-BR/career/nectar-crm"]`);
  await page.waitFor(`!!document.querySelector("dialog[open] h2")`, "a janela", 8000);
  await page.waitFor(DRAWN("dialog[open]"), "os logos da janela", 8000).catch(() => {});
  await sleep(300);
  await measureContrast(page, t, "a janela", "dialog[open]", 5);
  t.equal(page.errors, [], "nenhum erro no console");
}

/**
 * Sem dependência externa (verificação 110): nada é pedido a outra origem, o
 * sprite vem com hash no nome e cache imutável, e sem JavaScript os logos
 * aparecem do mesmo jeito.
 */
async function ownSite(page, t) {
  const origin = new URL(BASE).origin;
  const asked = [];
  const off = page.on("Network.requestWillBeSent", ({ request }) => asked.push(request.url));
  for (const { path } of PLACES.filter((p, i, all) => all.findIndex((q) => q.path === p.path) === i)) {
    await site(page, path, { motion: "reduce" });
  }
  off();
  const elsewhere = asked.filter((url) => !/^(data|blob):/.test(url) && new URL(url).origin !== origin);
  t.equal([...new Set(elsewhere)], [], "nenhum pedido a outra origem");
  const sprite = asked.find((url) => /\/_next\/static\/media\/tech-logos\.[\w-]+\.svg/.test(url));
  t.ok(sprite, "o sprite é pedido ao próprio site", sprite ?? "nenhum");
  if (sprite) {
    const head = await page.evaluate(`fetch(${js(sprite.split("#")[0])}).then((r) => ({ status: r.status, type: r.headers.get("content-type"), cache: r.headers.get("cache-control") }))`);
    t.equal(head, { status: 200, type: "image/svg+xml", cache: "public, max-age=31536000, immutable" }, "com cache imutável");
  }

  await page.call("Emulation.setScriptExecutionDisabled", { value: true });
  for (const path of ["/pt-BR/projects", "/en/summary"]) {
    await page.open(path);
    const scope = path.endsWith("summary") ? "main [data-fact=stack]" : "main ul[class*=grid]";
    await page.waitFor(DRAWN(scope), `${path}: os logos desenhados`, 8000).catch(() => {});
    t.ok(await page.evaluate(DRAWN(scope)), `sem JavaScript, ${path} desenha os logos`);
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

export function techCases() {
  return [
    { name: "tech:onde aparece", run: everywhere },
    { name: "tech:nome certo", run: rightName },
    { name: "tech:contraste", run: contrast },
    { name: "tech:do próprio site", run: ownSite },
  ];
}
