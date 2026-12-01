import { siteCard } from "@/lib/og-route";

/**
 * The home's card (LinkedIn, X, Slack previews), per language: the
 * availability and the opening's line; who and what he does are at the foot of
 * every card. Every other page has its own card next to it.
 */
const { generateImageMetadata, Image } = siteCard(({ dict }) => ({
  path: "",
  label: dict.site.pages.home,
  status: dict.site.opening.available,
  title: dict.site.opening.title,
}));

export { generateImageMetadata };
export default Image;
