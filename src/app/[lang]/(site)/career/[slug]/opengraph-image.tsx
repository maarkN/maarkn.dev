import { companyName } from "@/lib/n1/career";
import { siteCard } from "@/lib/og-route";
import { timelineBySlug } from "@/lib/timeline";

/** An experience's card: role and company, the line that sums it up, period and stack. */
const { generateImageMetadata, Image } = siteCard(({ slug, dict }) => {
  const entry = timelineBySlug(slug);
  const label = dict.site.pages.career;
  if (!entry) return { path: "/career", label, title: dict.site.n1.pages.career.title, subtitle: dict.site.n1.pages.career.lead };

  const role = (dict.about.timeline as Record<string, { role: string }>)[entry.key]?.role ?? entry.company;
  const detail = (dict.career as { details: Record<string, { tagline: string } | undefined> }).details[entry.slug];
  return {
    path: `/career/${slug}`,
    label,
    title: `${role} — ${companyName(entry.company)}`,
    subtitle: detail?.tagline,
    lines: [entry.period, entry.tech.join(" · ")],
    status: entry.current ? dict.site.n1.pages.career.current : undefined,
  };
});

export { generateImageMetadata };
export default Image;
