import { siteCard } from "@/lib/og-route";

/** The notes' card. */
const { generateImageMetadata, Image } = siteCard(({ dict }) => ({
  path: "/blog",
  label: dict.site.pages.blog,
  title: dict.site.n1.pages.notes.title,
  subtitle: dict.site.n1.pages.notes.lead,
}));

export { generateImageMetadata };
export default Image;
