import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageCover } from "@/components/n1/pages/cover";
import { NoteCard } from "@/components/n1/pages/notes/note-card";
import styles from "@/components/n1/pages/notes/notes.module.css";
import pageStyles from "@/components/n1/pages/page.module.css";
import { getDictionary, hasLocale } from "@/i18n/config";
import { counted, fill } from "@/lib/admin/text";
import { getPosts } from "@/lib/ghost";
import { pageMetadata } from "@/lib/seo";
import { pageHref } from "@/lib/site/pages";

export const revalidate = 300;

export async function generateMetadata({ params }: PageProps<"/[lang]/blog">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const { site } = await getDictionary(lang);
  return pageMetadata(lang, "/blog", { title: site.pages.blog, description: site.n1.pages.notes.lead });
}

/**
 * The notes, in N1, newest first, each a card with its image or monogram, its
 * date, reading time and topics, and the language it is written in when it
 * is not the page's. They come from Ghost; while it does not answer, the
 * notes kept in the repository.
 */
export default async function NotesPage({ params }: PageProps<"/[lang]/blog">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const t = (await getDictionary(lang)).site.n1.pages.notes;
  const posts = [...(await getPosts(20))].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const notes = pageHref(lang, "blog");

  return (
    <>
      <PageCover kicker={fill(t.kicker, { count: posts.length })} title={t.title} lead={t.lead} />
      <div className={`${pageStyles.paper} ${pageStyles.band}`} data-surface="paper">
        <div className="frame">
          {posts.length === 0 ? (
            <p className={styles.empty}>{t.empty}</p>
          ) : (
            <>
              <p className={`mono ${styles.count}`}>{counted(t.count, posts.length)}</p>
              <ol className={styles.list}>
                {posts.map((post) => (
                  <li key={post.slug}>
                    <NoteCard post={post} href={`${notes}/${post.slug}`} locale={lang} words={t} />
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      </div>
    </>
  );
}
