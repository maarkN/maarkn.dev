import { fill } from "@/lib/admin/text";
import { getPostBySlug } from "@/lib/ghost";
import { siteCard } from "@/lib/og-route";

export const revalidate = 300;

/** A note's card: title, excerpt, reading time and topics. */
const { generateImageMetadata, Image } = siteCard(async ({ slug, dict }) => {
  const label = dict.site.pages.blog;
  const post = await getPostBySlug(slug);
  if (!post) return { path: "/blog", label, title: dict.site.n1.pages.notes.title, subtitle: dict.site.n1.pages.notes.lead };

  const meta = [fill(dict.site.n1.pages.notes.minutes, { count: post.readingTime || 1 }), ...post.tags.map((t) => t.name)];
  return {
    path: `/blog/${slug}`,
    label,
    title: post.title,
    subtitle: post.excerpt || undefined,
    lines: [meta.join(" · ")],
  };
});

export { generateImageMetadata };
export default Image;
