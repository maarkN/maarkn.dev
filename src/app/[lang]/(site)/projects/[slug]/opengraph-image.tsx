import { siteCard } from "@/lib/og-route";
import { getProjectBySlug } from "@/lib/projects-repo";

/** A project's card: name, summary, year and category, stack. */
const { generateImageMetadata, Image } = siteCard(async ({ locale, slug, dict }) => {
  const p = dict.projects;
  const project = await getProjectBySlug(slug, locale);
  if (!project) {
    return { path: "/projects", label: dict.site.pages.projects, title: dict.site.n1.pages.projects.title, subtitle: dict.site.n1.pages.projects.lead };
  }
  return {
    path: `/projects/${slug}`,
    label: dict.site.pages.projects,
    title: project.name,
    subtitle: project.tagline?.value || undefined,
    lines: [`${project.year} · ${p.categories[project.category]}`, project.stack.join(" · ")],
  };
});

export { generateImageMetadata };
export default Image;
