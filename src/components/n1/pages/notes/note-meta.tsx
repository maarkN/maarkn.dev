import type { Post } from "@/lib/ghost";
import { fill } from "@/lib/admin/text";
import styles from "./notes.module.css";

export type NoteWords = {
  minutes: string;
  topics: string;
  language: Record<string, string>;
};

const formatDate = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(iso));

/**
 * When a note was published, how long it takes to read, the language it is
 * written in when it is not the page's, and its topics, named for a screen
 * reader.
 */
export function NoteMeta({ post, locale, words }: { post: Post; locale: string; words: NoteWords }) {
  const other = post.lang !== locale ? post.lang : undefined;
  return (
    <ul className={`mono ${styles.meta}`}>
      <li>
        <time dateTime={post.publishedAt}>{formatDate(post.publishedAt, locale)}</time>
      </li>
      <li>{fill(words.minutes, { count: post.readingTime || 1 })}</li>
      {other && <li>{words.language[other] ?? other}</li>}
      {post.tags.length > 0 && (
        <li className={styles.topics}>
          <span className="sr-only">{words.topics}: </span>
          {post.tags.map((tag) => tag.name).join(" · ")}
        </li>
      )}
    </ul>
  );
}
