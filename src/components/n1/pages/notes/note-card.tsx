import Link from "next/link";
import { Icon } from "@/components/n1/kit/icon";
import type { Post } from "@/lib/ghost";
import { NoteMeta, type NoteWords } from "./note-meta";
import styles from "./notes.module.css";

/**
 * A note in the list: its cover image or, without one, its monogram on a
 * dark tile of the same size, in N1's colours (not the ones Ghost's slug
 * gives it); then when, how long, the topics, the title and the excerpt. The
 * whole card opens it (the title's link covers it).
 */
export function NoteCard({ post, href, locale, words }: { post: Post; href: string; locale: string; words: NoteWords }) {
  const other = post.lang !== locale ? post.lang : undefined;
  return (
    <article className={styles.card} data-enter="">
      <div className={styles.tile} aria-hidden="true">
        {post.featureImage ? (
          // An image from Ghost, any host (the CSP's `img-src https:`): not through next/image.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.featureImage} alt="" width={1200} height={750} loading="lazy" decoding="async" />
        ) : (
          <span className={styles.monogram}>{post.cover.monogram}</span>
        )}
      </div>
      <div className={styles.cardBody}>
        <NoteMeta post={post} locale={locale} words={words} />
        <h2 className={styles.cardTitle} lang={other}>
          <Link href={href} className={styles.cardLink}>
            {post.title}
          </Link>
        </h2>
        {post.excerpt && (
          <p className={styles.excerpt} lang={other}>
            {post.excerpt}
          </p>
        )}
        <Icon name="right" className={styles.cardArrow} />
      </div>
    </article>
  );
}
