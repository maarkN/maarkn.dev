import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BeamLink } from "@/components/holo/link";
import { NoteMeta } from "@/components/site/notes/meta";
import styles from "@/components/site/notes/notes.module.css";
import pageStyles from "@/components/site/page.module.css";
import { getDictionary, hasLocale } from "@/i18n/config";
import { getPostBySlug } from "@/lib/ghost";
import { sanitizePostHtml } from "@/lib/sanitize-post-html";
import { pageHref } from "@/lib/site/pages";
import { routeAlternates } from "@/lib/seo";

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
  if (!post) return {};
  return {
    title: post.title,
    description: post.excerpt,
    alternates: routeAlternates(lang, `/blog/${slug}`),
    openGraph: {
      title: post.title,
      description: post.excerpt,
      type: "article",
      publishedTime: post.publishedAt,
    },
  };
}

/**
 * A note: the path back, its title, date, reading time and topics, its
 * excerpt, and the text, in the language it is written in. An address that is
 * no note answers 404 (`not-found.tsx`).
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
  const t = dict.site.notes;
  const notes = pageHref(lang, "blog");
  const other = post.lang !== lang ? post.lang : undefined;

  return (
    <article className={styles.note} aria-labelledby="note-title">
      <nav aria-label={t.trail} className={pageStyles.trail}>
        <ol>
          <li>
            <BeamLink href={notes}>{dict.site.pages.blog}</BeamLink>
          </li>
          <li aria-current="page" lang={other}>
            {post.title}
          </li>
        </ol>
      </nav>
      <header className={styles.noteHead}>
        <h1 id="note-title" tabIndex={-1} lang={other}>
          {post.title}
        </h1>
        <NoteMeta post={post} locale={lang} dict={dict} />
        {post.excerpt && (
          <p className={styles.excerptLead} lang={other}>
            {post.excerpt}
          </p>
        )}
      </header>
      <div className={styles.prose} lang={other} dangerouslySetInnerHTML={{ __html: reachableCode(sanitizePostHtml(post.html)) }} />
      <p className={styles.back}>
        <BeamLink href={notes}>{t.back}</BeamLink>
      </p>
    </article>
  );
}
