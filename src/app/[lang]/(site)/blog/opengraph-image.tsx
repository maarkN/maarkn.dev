import { siteCard } from "@/lib/og-route";

/** The notes' card. */
const { generateImageMetadata, Image } = siteCard(({ dict }) => ({
  path: "/blog",
  label: dict.site.pages.blog,
  title: dict.blog.title,
  subtitle: dict.blog.sub,
}));

export { generateImageMetadata };
export default Image;
