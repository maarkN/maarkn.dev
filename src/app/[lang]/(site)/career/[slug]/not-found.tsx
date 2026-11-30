import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { PageNotFound } from "@/components/site/not-found";

/**
 * An address that is no experience: 404, inside the site, with the way to the
 * career. A not-found file gets no params, so both languages go to the browser,
 * which picks the one in the address; only these few words.
 */
export default function NotFound() {
  return (
    <PageNotFound
      labels={{ en: en.site.career.notFound, "pt-BR": ptBR.site.career.notFound }}
      fallback="en"
      path="/career"
    />
  );
}
