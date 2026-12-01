import { siteCard } from "@/lib/og-route";

/** The projects' card. */
const { generateImageMetadata, Image } = siteCard(({ dict }) => ({
  path: "/projects",
  label: dict.site.pages.projects,
  title: dict.projects.page.title,
  subtitle: dict.projects.page.sub,
}));

export { generateImageMetadata };
export default Image;
