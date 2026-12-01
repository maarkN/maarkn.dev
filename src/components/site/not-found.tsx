"use client";

import { useParams } from "next/navigation";
import { HoloLink } from "@/components/holo/link";
import styles from "./page.module.css";

type Words = { title: string; text: string; list: string };

/**
 * "This is not here", in the language of the address, and the way to the list
 * it should have been in (`path`, after the language). A not-found file gets
 * no params, so both languages come in, and only these few words.
 */
export function PageNotFound({
  labels,
  fallback,
  path,
}: {
  labels: Record<string, Words>;
  fallback: string;
  path: string;
}) {
  const { lang } = useParams<{ lang: string }>();
  const locale = Object.hasOwn(labels, lang) ? lang : fallback;
  const t = labels[locale];
  return (
    <div className={styles.missing}>
      <h1 tabIndex={-1}>{t.title}</h1>
      <p>{t.text}</p>
      <HoloLink href={`/${locale}${path}`} variant="primary" seed={`not-found-${path}`}>
        {t.list}
      </HoloLink>
    </div>
  );
}
