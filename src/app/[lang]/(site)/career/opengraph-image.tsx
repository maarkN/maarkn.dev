import { siteCard } from "@/lib/og-route";

/** The career's card. */
const { generateImageMetadata, Image } = siteCard(({ dict }) => ({
  path: "/career",
  label: dict.site.pages.career,
  title: dict.site.career.title,
  subtitle: dict.site.career.lead,
}));

export { generateImageMetadata };
export default Image;
