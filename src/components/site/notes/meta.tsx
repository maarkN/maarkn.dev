import type { Dictionary } from "@/i18n/config";
import type { Post } from "@/lib/ghost";
import styles from "./notes.module.css";

/** "12 April 2026", in the language of the page; an unreadable date as it came. */
export function noteDate(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(date);
}

/**
 * When it was published, how long it takes to read and its topics; and, when
 * it is written in another language than the page, which one.
 */
export function NoteMeta({ post, locale, dict }: { post: Post; locale: string; dict: Dictionary }) {
  const t = dict.site.notes;
  return (
    <ul className={styles.meta}>
      <li>
        <time dateTime={post.publishedAt}>{noteDate(post.publishedAt, locale)}</time>
      </li>
      <li>
        {post.readingTime || 1} {dict.blog.readingTime}
      </li>
      {post.lang !== locale && <li className={styles.language}>{t.language[post.lang]}</li>}
      {post.tags.length > 0 && (
        <li>
          <span className={styles.hidden}>{t.topics}: </span>
          <span lang={post.lang !== locale ? post.lang : undefined}>{post.tags.map((tag) => tag.name).join(" · ")}</span>
        </li>
      )}
    </ul>
  );
}
