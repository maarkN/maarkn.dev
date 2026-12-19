import { siteCard } from "@/lib/og-route";
import { site } from "@/lib/site";

const strip = (url: string) => url.replace(/^https?:\/\//i, "");

/** The links' card: name, role, the channels that matter and the availability. */
const { generateImageMetadata, Image } = siteCard(({ dict }) => ({
  path: "/links",
  label: dict.site.pages.links,
  status: dict.site.n1.pages.links.available,
  title: site.name,
  subtitle: dict.site.n1.pages.links.role,
  lines: [site.email, `${strip(site.social.linkedin)} · ${strip(site.social.github)}`],
}));

export { generateImageMetadata };
export default Image;
