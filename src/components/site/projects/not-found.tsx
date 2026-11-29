"use client";

import { useParams } from "next/navigation";
import { HoloLink } from "@/components/holo/link";
import styles from "./projects.module.css";

type Words = { title: string; text: string; list: string };

/** "This project is not here", in the language of the address, and the list. */
export function ProjectNotFound({ labels, fallback }: { labels: Record<string, Words>; fallback: string }) {
  const { lang } = useParams<{ lang: string }>();
  const locale = Object.hasOwn(labels, lang) ? lang : fallback;
  const t = labels[locale];
  return (
    <main id="content" tabIndex={-1} className={`site-root ${styles.page}`}>
      <div className={styles.missing}>
        <h1 tabIndex={-1}>{t.title}</h1>
        <p>{t.text}</p>
        <HoloLink href={`/${locale}/projects`} variant="primary" seed="not-found-list">
          {t.list}
        </HoloLink>
      </div>
    </main>
  );
}
