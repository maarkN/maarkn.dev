import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { PageNotFound } from "@/components/site/not-found";

/**
 * An address that is no note: 404, inside the site, with the way to the list.
 * A not-found file gets no params, so both languages go to the browser, which
 * picks the one in the address; only these few words.
 */
export default function NotFound() {
  return (
    <PageNotFound
      labels={{ en: en.site.notes.notFound, "pt-BR": ptBR.site.notes.notFound }}
      fallback="en"
      path="/blog"
    />
  );
}
