import { siteCard } from "@/lib/og-route";
import { timelineBySlug } from "@/lib/timeline";

/** An experience's card: role and company, the line that sums it up, period and stack. */
const { generateImageMetadata, Image } = siteCard(({ slug, dict }) => {
  const entry = timelineBySlug(slug);
  const label = dict.site.pages.career;
  if (!entry) return { path: "/career", label, title: dict.site.career.title, subtitle: dict.site.career.lead };

  const role = (dict.about.timeline as Record<string, { role: string }>)[entry.key]?.role ?? entry.company;
  const detail = (dict.career as { details: Record<string, { tagline: string } | undefined> }).details[entry.slug];
  return {
    path: `/career/${slug}`,
    label,
    title: `${role} — ${entry.company}`,
    subtitle: detail?.tagline,
    lines: [entry.period, entry.tech.join(" · ")],
    status: entry.current ? dict.site.home.experience.now : undefined,
  };
});

export { generateImageMetadata };
export default Image;
