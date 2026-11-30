import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HoloCard } from "@/components/holo/card";
import { NoteMeta } from "@/components/site/notes/meta";
import styles from "@/components/site/notes/notes.module.css";
import pageStyles from "@/components/site/page.module.css";
import { getDictionary, hasLocale } from "@/i18n/config";
import { counted } from "@/lib/admin/text";
import { getPosts } from "@/lib/ghost";
import { pageHref } from "@/lib/site/pages";
import { routeAlternates } from "@/lib/seo";

export const revalidate = 300;

export async function generateMetadata({ params }: PageProps<"/[lang]/blog">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return {
    title: "Writing",
    description:
      "Field notes from Marco Filho on building products, AI, architecture and the discipline of shipping.",
    alternates: routeAlternates(lang, "/blog"),
  };
}

/**
 * The notes, newest first, each with its date, reading time and topics, and
 * the language it is written in when it is not the page's. They come from
 * Ghost; while it does not answer, the notes kept in the repository.
 */
export default async function NotesPage({ params }: PageProps<"/[lang]/blog">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = await getDictionary(lang);
  const posts = [...(await getPosts(20))].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const notes = pageHref(lang, "blog");

  return (
    <>
      <header className={pageStyles.head}>
        <h1 tabIndex={-1}>{dict.blog.title}</h1>
        <p className={pageStyles.lead}>{dict.blog.sub}</p>
        {posts.length > 0 && <p className={styles.count}>{counted(dict.site.notes.count, posts.length)}</p>}
      </header>

      {posts.length === 0 ? (
        <p className={styles.empty}>{dict.blog.empty}</p>
      ) : (
        <ol className={styles.list}>
          {posts.map((post) => {
            const other = post.lang !== lang ? post.lang : undefined;
            return (
              <li key={post.slug}>
                <HoloCard title={post.title} titleLang={other} heading="h2" href={`${notes}/${post.slug}`}>
                  <NoteMeta post={post} locale={lang} dict={dict} />
                  {post.excerpt && (
                    <p className={styles.excerpt} lang={other}>
                      {post.excerpt}
                    </p>
                  )}
                </HoloCard>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
