/**
 * A auditoria final do site público em scripts/e2e-site.mjs
 * (`rebrand-12-cutover`, verificação 131; N1 em n1-redesign): axe em cada
 * tipo de página, um caso por idioma, no visual único do site (D1). Os casos
 * de cada área já medem a sua página com mais detalhe (contraste contra os
 * pixels, a janela, o menu aberto); este garante que nenhuma combinação de
 * página e idioma ficou de fora. A Versão CLI tem as paletas dela, medidas em
 * `cli:axe`.
 */
import { axe, noOverflow, ready, site } from "./e2e-chrome.mjs";

const BASE = process.env.E2E_BASE ?? "http://localhost:5050";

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

async function sweep(page, t, locale) {
  for (const path of PATHS) {
    const at = `/${locale}${path}`;
    await site(page, at, { motion: "reduce" });
    await page.hover({ x: 2, y: 2 });
    await axe(page, t, at, { atLeast: 5 });
    await noOverflow(page, t, at);
  }
  /* O 404, que `page.open` recusa por não ser 200. */
  const lost = `/${locale}/projects/no-such-project`;
  await page.call("Page.navigate", { url: `${BASE}${lost}` });
  await ready(page);
  await axe(page, t, lost, { atLeast: 3 });
  await noOverflow(page, t, lost);
  t.equal(page.errors.filter((e) => !e.includes(`404 (Not Found) (${BASE}${lost})`)), [], "nenhum erro no console além do próprio 404");
}

export const auditCases = LOCALES.map((locale) => ({
  name: `auditoria:axe ${locale}`,
  run: (page, t) => sweep(page, t, locale),
}));
