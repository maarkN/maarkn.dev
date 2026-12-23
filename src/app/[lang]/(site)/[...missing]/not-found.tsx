import { PageNotFound } from "@/components/n1/pages/not-found";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";

/**
 * An address that is no page of the site (`page.tsx`, beside it): 404, inside
 * the site's chrome, with the way to the start. Here and not at the root of
 * `(site)`, where every page would preload its styles. A not-found file gets
 * no params, so both languages go to the browser, which picks the one in the
 * address; only these few words. The projects, the career and the notes have
 * their own, with the way to their list.
 */
const words = (n: typeof en.site.n1.notFound) => ({
  kicker: n.kicker,
  title: n.title,
  text: n.page.text,
  home: n.home,
});

export default function NotFound() {
  return (
    <main id="content" tabIndex={-1} className="n1-root">
      <PageNotFound words={{ en: words(en.site.n1.notFound), "pt-BR": words(ptBR.site.n1.notFound) }} />
    </main>
  );
}
