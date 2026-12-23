import { siteCard } from "@/lib/og-route";

/** The career's card. */
const { generateImageMetadata, Image } = siteCard(({ dict }) => ({
  path: "/career",
  label: dict.site.pages.career,
  title: dict.site.n1.pages.career.title,
  subtitle: dict.site.n1.pages.career.lead,
}));

export { generateImageMetadata };
export default Image;
