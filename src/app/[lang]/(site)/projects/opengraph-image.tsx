import { siteCard } from "@/lib/og-route";

/** The projects' card. */
const { generateImageMetadata, Image } = siteCard(({ dict }) => ({
  path: "/projects",
  label: dict.site.pages.projects,
  title: dict.site.n1.pages.projects.title,
  subtitle: dict.site.n1.pages.projects.lead,
}));

export { generateImageMetadata };
export default Image;
