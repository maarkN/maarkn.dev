"use client";

import { useParams } from "next/navigation";
import { ButtonLink } from "@/components/n1/kit/button";
import { PageCover } from "./cover";
import styles from "./page.module.css";

export type LostWords = {
  kicker: string;
  title: string;
  text: string;
  /** The way to the list the address was in; an address in no list has only the start. */
  list?: string;
  home: string;
};

/**
 * An address that is no project, experience or note: 404 inside the site's
 * chrome, with one `h1`, the list it belongs to and the start; an address that
 * is no page at all (`[...missing]`) has only the start. A not-found
 * file gets no params, so the words of both languages come in and the
 * address picks one; only these few words.
 */
export function PageNotFound({
  words,
  path,
  fallback = "en",
}: {
  words: Record<string, LostWords>;
  /** The list, under the language: `/projects`. */
  path?: string;
  fallback?: string;
}) {
  const { lang } = useParams<{ lang: string }>();
  const locale = lang && Object.hasOwn(words, lang) ? lang : fallback;
  const t = words[locale];
  return (
    <PageCover className={styles.lost} kicker={t.kicker} title={t.title} lead={t.text}>
      <div className={styles.actions}>
        {path && t.list && (
          <ButtonLink href={`/${locale}${path}`} variant="primary" icon="right">
            {t.list}
          </ButtonLink>
        )}
        <ButtonLink href={`/${locale}`} variant={path ? "ghost" : "primary"} icon={path ? undefined : "right"}>
          {t.home}
        </ButtonLink>
      </div>
    </PageCover>
  );
}
