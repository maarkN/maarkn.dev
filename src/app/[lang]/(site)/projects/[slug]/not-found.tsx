import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { ProjectNotFound } from "@/components/site/projects/not-found";

/**
 * An address that is no project (`notFound()` in the page): 404, inside the
 * site, with the way to the list. A not-found file gets no params, so both
 * languages go to the browser, which picks the one in the address; only these
 * few words, never the dictionaries.
 */
export default function NotFound() {
  return (
    <ProjectNotFound
      labels={{ en: en.projects.detail.notFound, "pt-BR": ptBR.projects.detail.notFound }}
      fallback="en"
    />
  );
}
