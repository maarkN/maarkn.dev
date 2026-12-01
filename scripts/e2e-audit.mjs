/**
 * A auditoria final do site público em scripts/e2e-site.mjs
 * (`rebrand-12-cutover`, verificação 131): axe em cada tipo de página, nos dois
 * idiomas, um caso por tema. Os casos de cada área já medem a sua página com
 * mais detalhe (contraste contra os pixels, a janela, o menu aberto); este
 * garante que nenhuma combinação de página, idioma e tema ficou de fora. A
 * Versão CLI tem as paletas dela, medidas em `cli:axe`.
 */
import { axe, noOverflow, site } from "./e2e-chrome.mjs";

const THEMES = ["dusk", "light", "dracula"];
const LOCALES = ["en", "pt-BR"];
/** Uma página de cada tipo: a lista vazia e a nota que o blog sem Ghost serve incluídas. */
const PATHS = [
  "",
  "/projects",
  "/projects?q=zzzz",
  "/projects/remote-harness",
  "/career",
  "/career/nectar-crm",
  "/summary",
  "/blog",
  "/blog/voip-from-scratch",
  "/links",
];

async function sweep(page, t, theme) {
  for (const locale of LOCALES) {
    for (const path of PATHS) {
      const at = `/${locale}${path}`;
      await site(page, at, { theme, motion: "reduce" });
      await page.hover({ x: 2, y: 2 });
      await axe(page, t, `${theme}, ${at}`, { atLeast: 5 });
      await noOverflow(page, t, `${theme}, ${at}`);
    }
  }
  t.equal(page.errors, [], "nenhum erro no console");
}

export const auditCases = THEMES.map((theme) => ({
  name: `auditoria:axe ${theme}`,
  run: (page, t) => sweep(page, t, theme),
}));
