import { PageNotFound } from "@/components/n1/pages/not-found";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";

/**
 * An address that is no experience: 404, inside the site, with the way to the
 * career. A not-found file gets no params, so both languages go to the
 * browser, which picks the one in the address; only these few words.
 */
const words = (n: typeof en.site.n1.notFound) => ({
  kicker: n.kicker,
  title: n.title,
  text: n.experience.text,
  list: n.experience.list,
  home: n.home,
});

export default function NotFound() {
  return <PageNotFound words={{ en: words(en.site.n1.notFound), "pt-BR": words(ptBR.site.n1.notFound) }} path="/career" />;
}
