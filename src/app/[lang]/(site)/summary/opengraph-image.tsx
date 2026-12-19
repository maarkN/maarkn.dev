import { siteCard } from "@/lib/og-route";

/** The 1-minute summary's card: for whoever screens résumés, with the availability. */
const { generateImageMetadata, Image } = siteCard(({ dict }) => ({
  path: "/summary",
  label: dict.site.pages.summary,
  status: dict.site.n1.pages.links.available,
  title: dict.site.n1.pages.summary.title,
  subtitle: dict.site.n1.pages.summary.lead,
}));

export { generateImageMetadata };
export default Image;
