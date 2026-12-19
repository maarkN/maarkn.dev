import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/n1/kit/button";
import { Trail } from "@/components/n1/pages/cover";
import { lostMetadata } from "@/components/n1/pages/lost";
import { NoteMeta } from "@/components/n1/pages/notes/note-meta";
import styles from "@/components/n1/pages/notes/notes.module.css";
import pageStyles from "@/components/n1/pages/page.module.css";
import { getDictionary, hasLocale } from "@/i18n/config";
import { getPostBySlug } from "@/lib/ghost";
import { sanitizePostHtml } from "@/lib/sanitize-post-html";
import { pageMetadata } from "@/lib/seo";
import { pageHref } from "@/lib/site/pages";

export const revalidate = 300;
export const dynamicParams = true;

/**
 * A block of code is a tab stop: when it is wider than the screen it scrolls
 * on its own, and not every browser lets the keyboard reach a box that scrolls.
 * Added after the sanitizer, to its output.
 */
const reachableCode = (html: string) => html.replace(/<pre(?=[\s>])/g, '<pre tabindex="0"');

export async function generateMetadata({ params }: PageProps<"/[lang]/blog/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) return {};
  const post = await getPostBySlug(slug);
  if (!post) return lostMetadata(lang);
  const metadata = pageMetadata(lang, `/blog/${slug}`, {
    title: post.title,
    description: post.excerpt,
    type: "article",
  });
  return { ...metadata, openGraph: { ...metadata.openGraph, type: "article", publishedTime: post.publishedAt } };
}

/**
 * A note, in N1: the path back, its date, reading time and topics, its title
 * and excerpt on the dark ground, and the text on paper, in the language it
 * is written in. An address that is no note answers 404 (`not-found.tsx`).
 *
 * The body is EXTERNAL HTML: Ghost is a hosted CMS with its own login and its
 * own CVEs, and this page shares an origin with `/admin`, where the session
 * cookie lives. One hostile post would otherwise run script in that origin, so
 * the HTML goes through `sanitizePostHtml` (server-side allowlist) before it
 * is ever handed to `dangerouslySetInnerHTML` — a CSP is containment on top,
 * not a replacement. See `@/lib/sanitize-post-html`.
 */
export default async function NotePage({ params }: PageProps<"/[lang]/blog/[slug]">) {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) notFound();

  const post = await getPostBySlug(slug);
  if (!post) notFound();

  const dict = await getDictionary(lang);
  const words = dict.site.n1.pages;
  const t = words.notes;
  const notes = pageHref(lang, "blog");
  const other = post.lang !== lang ? post.lang : undefined;

  return (
    <article aria-labelledby="note-title">
      <header className={pageStyles.cover}>
        <div className={`frame ${styles.reading}`}>
          <Trail
            label={words.trail}
            steps={[{ label: dict.site.pages.blog, href: notes }, { label: post.title, lang: other }]}
          />
          <h1 id="note-title" tabIndex={-1} className={pageStyles.title} data-long="" lang={other}>
            {post.title}
          </h1>
          {post.excerpt && (
            <p className={`lead ${pageStyles.lead}`} lang={other}>
              {post.excerpt}
            </p>
          )}
          <div className={styles.coverMeta}>
            <NoteMeta post={post} locale={lang} words={t} />
          </div>
        </div>
      </header>
      <div className={`${pageStyles.paper} ${pageStyles.band}`} data-surface="paper">
        <div className={`frame ${styles.reading}`}>
          <div className={styles.prose} lang={other} dangerouslySetInnerHTML={{ __html: reachableCode(sanitizePostHtml(post.html)) }} />
          <p className={styles.back}>
            <ButtonLink href={notes} icon="left" iconBefore>
              {t.back}
            </ButtonLink>
          </p>
        </div>
      </div>
    </article>
  );
}
