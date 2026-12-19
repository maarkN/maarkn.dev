/**
 * Casos do script de boot em scripts/e2e-site.mjs (`src/lib/theme-boot.ts`, o
 * único do layout de `[lang]`): no site, o movimento reduzido do N1 entra
 * antes da primeira pintura, e um tema do site antigo guardado não chega à
 * página (D1, um visual só); na Versão CLI, a paleta e a fonte, que não
 * conversam com o site.
 *
 * Os temas que continuam são os do backoffice: `WATCH_FIRST_PAINT`, `save` e
 * `themeAtFirstPaint` são de scripts/e2e-admin.mjs e da referência do
 * holograma (`--holo`), que os medem em `data-site-theme`.
 */

/**
 * Anota quando o tema entrou no <html> e quando a página pintou. `observe` de
 * `paint` chega depois; a comparação é entre os dois instantes, não entre a
 * ordem dos avisos.
 */
export const WATCH_FIRST_PAINT = `
  window.__theme = null;
  new MutationObserver(() => {
    const value = document.documentElement && document.documentElement.getAttribute("data-site-theme");
    if (value && !window.__theme) window.__theme = { value, at: performance.now() };
  }).observe(document, { attributes: true, childList: true, subtree: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.name === "first-paint") window.__paint = entry.startTime;
    }
  }).observe({ type: "paint", buffered: true });
`;

export const save = (entries) =>
  `for (const [k, v] of ${JSON.stringify(Object.entries(entries))}) { try { localStorage.setItem(k, v) } catch {} }`;

/** O tema já estava lá quando a página pintou pela primeira vez? */
export async function themeAtFirstPaint(page, t, expected) {
  await page.waitFor(`window.__paint !== undefined`, "a primeira pintura", 5000);
  const { theme, paint } = await page.evaluate(`({ theme: window.__theme, paint: window.__paint })`);
  t.equal(theme?.value, expected, "o tema aplicado");
  t.ok(
    theme && theme.at <= paint,
    "o tema entrou antes da primeira pintura",
    `tema em ${theme?.at?.toFixed(1)} ms, pintura em ${paint.toFixed(1)} ms`,
  );
}

const attr = (name) => `document.documentElement.getAttribute(${JSON.stringify(name)})`;

/**
 * Cada valor que `data-motion` teve no <html>, com o instante, e a primeira
 * pintura: o movimento do N1 não pode trocar depois que a página aparece.
 */
const WATCH_MOTION = `
  window.__motion = [];
  new MutationObserver(() => {
    const value = document.documentElement && document.documentElement.getAttribute("data-motion");
    const last = window.__motion.at(-1);
    if (!last || last.value !== value) window.__motion.push({ value, at: performance.now() });
  }).observe(document, { attributes: true, childList: true, subtree: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.name === "first-paint") window.__paint = entry.startTime;
    }
  }).observe({ type: "paint", buffered: true });
`;

const BLOCK_STORAGE = `
  Object.defineProperty(window, "localStorage", {
    get() { throw new DOMException("denied", "SecurityError"); },
  });
`;

/**
 * Uma primeira visita a `/en` com o sistema pedindo `motion`: o `data-motion`
 * esperado (`"reduce"` ou `null`) já estava no primeiro quadro e não mudou
 * depois. Um tema do site antigo nunca chega ao documento.
 */
async function firstFrame(page, t, { motion = "no-preference", before = "", expected }) {
  await page.prefer({ scheme: "light", motion });
  await page.beforeLoad(before + WATCH_MOTION + WATCH_FIRST_PAINT);
  await page.open("/en");
  await page.waitFor(`window.__paint !== undefined`, "a primeira pintura", 5000);
  await new Promise((r) => setTimeout(r, 300));
  const { seen, paint, theme } = await page.evaluate(`({ seen: window.__motion, paint: window.__paint, theme: window.__theme })`);
  const atPaint = [...seen].reverse().find((entry) => entry.at <= paint)?.value ?? null;
  t.equal(atPaint, expected, `no primeiro quadro, data-motion ${expected ?? "ausente"}`);
  t.equal(
    seen.filter((entry) => entry.at > paint).map((entry) => entry.value),
    [],
    "e não muda depois que a página aparece",
  );
  t.equal(theme, null, "nenhum tema do site no documento");
  t.equal(page.errors, [], "nenhum erro no console");
}

/** Na Versão CLI, escolhe a paleta como quem usa: digitando o comando. */
async function command(page, text) {
  await page.waitFor(`!document.querySelector("[data-boot]")`, "o boot terminar");
  await page.evaluate(`document.querySelector("#cmd").focus()`);
  await page.type(text);
  await page.press("Enter");
}

export const themeCases = [
  {
    name: "theme:primeira visita, sistema sem preferência",
    run: (page, t) => firstFrame(page, t, { expected: null }),
  },
  {
    name: "theme:primeira visita, sistema em reduzir",
    run: (page, t) => firstFrame(page, t, { motion: "reduce", expected: "reduce" }),
  },
  {
    name: "theme:ativar salvo contra o sistema",
    run: (page, t) => firstFrame(page, t, { motion: "reduce", before: save({ "maarkn-motion": "full" }), expected: null }),
  },
  {
    name: "theme:reduzir salvo contra o sistema",
    run: (page, t) => firstFrame(page, t, { before: save({ "maarkn-motion": "reduce" }), expected: "reduce" }),
  },
  {
    name: "theme:valor inválido",
    run: async (page, t) => {
      await firstFrame(page, t, { motion: "reduce", before: save({ "maarkn-motion": "dracula" }), expected: "reduce" });
      t.equal(await page.evaluate(`localStorage.getItem("maarkn-motion")`), "dracula", "o valor desconhecido não é reescrito");
    },
  },
  {
    name: "theme:armazenamento bloqueado",
    run: async (page, t) => {
      await firstFrame(page, t, { motion: "reduce", before: BLOCK_STORAGE, expected: "reduce" });
      t.equal(await page.evaluate(attr("data-theme")), "soft", "a Versão CLI fica na paleta padrão");
    },
  },
  {
    name: "theme:tema do site antigo guardado",
    run: async (page, t) => {
      for (const saved of ["dusk", "light", "dracula"]) {
        await firstFrame(page, t, { before: save({ "maarkn-site-theme": saved }), expected: null });
        t.equal(await page.evaluate(`localStorage.getItem("maarkn-site-theme")`), saved, `${saved}: fica guardado, para o backoffice`);
      }
    },
  },
  {
    name: "theme:a paleta da Versão CLI no primeiro quadro",
    run: async (page, t) => {
      await page.beforeLoad(
        save({ "maarkn-theme": "classic" }) +
          WATCH_FIRST_PAINT.replaceAll("data-site-theme", "data-theme").replace(
            "if (value &&",
            'if (value === "classic" &&',
          ),
      );
      await page.open("/en/terminal");
      await themeAtFirstPaint(page, t, "classic");
    },
  },
  {
    name: "theme:trocar na Versão CLI não altera o site",
    run: async (page, t) => {
      await page.prefer({ scheme: "dark" });
      await page.open("/en");
      await page.evaluate(`localStorage.setItem("maarkn-motion", "reduce")`);
      await page.open("/en");
      t.equal(await page.evaluate(attr("data-motion")), "reduce", "o site com movimento reduzido, escolhido no rodapé");
      await page.open("/en/terminal");

      await command(page, "theme classic");
      await page.waitFor(`${attr("data-theme")} === "classic"`, "a paleta trocar", 5000);
      t.equal(await page.evaluate(`localStorage.getItem("maarkn-motion")`), "reduce", "a escolha do site continua");

      await page.open("/en/terminal");
      t.equal(await page.evaluate(attr("data-theme")), "classic", "a Versão CLI volta em classic");
      await page.open("/en");
      t.equal(
        await page.evaluate(`[${attr("data-motion")}, ${attr("data-site-theme")}]`),
        ["reduce", null],
        "e o site, com o movimento escolhido e sem tema",
      );
      await page.open("/en/terminal");

      await command(page, "font daddytime");
      await page.waitFor(`${attr("data-font")} === "daddytime"`, "a fonte trocar", 5000);
      t.equal(await page.evaluate(`localStorage.getItem("maarkn-motion")`), "reduce", "a fonte também não mexe no site");
    },
  },
  {
    name: "theme:a Versão CLI não baixa as fontes do site",
    run: async (page, t) => {
      const fonts = [];
      const off = page.on("Network.requestWillBeSent", ({ request }) => {
        if (/\.(woff2?|otf|ttf)(\?|$)/.test(request.url)) fonts.push(request.url.split("/").pop());
      });
      await page.open("/en/terminal");
      await page.waitFor(`document.fonts.status === "loaded"`, "as fontes", 5000);
      /* O que os links à vista buscariam por antecipação também conta. */
      await page.waitFor(`!document.querySelector("[data-boot]")`, "o boot terminar");
      await new Promise((r) => setTimeout(r, 1500));
      off();
      t.ok(fonts.length > 0, "há fonte baixada");
      t.equal(
        fonts.filter((name) => /hubot|mona|daddy|anton|grotesk/i.test(name)),
        [],
        "só a fonte padrão da Versão CLI",
      );
    },
  },
  {
    name: "theme:o site não baixa a fonte alternativa da Versão CLI",
    run: async (page, t) => {
      await page.beforeLoad(save({ "maarkn-font": "daddytime" }));
      const fonts = [];
      const off = page.on("Network.requestWillBeSent", ({ request }) => {
        if (/\.(woff2?|otf|ttf)(\?|$)/.test(request.url)) fonts.push(request.url.split("/").pop());
      });
      await page.open("/en");
      await page.waitFor(`document.fonts.status === "loaded"`, "as fontes", 5000);
      off();
      t.equal(await page.evaluate(attr("data-font")), "daddytime", "a fonte escolhida na Versão CLI");
      t.equal(fonts.filter((name) => /daddy/i.test(name)), [], "a home não a baixa");
    },
  },
];
