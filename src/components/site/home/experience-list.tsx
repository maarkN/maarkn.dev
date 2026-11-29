"use client";

import { useRef, useState, type ComponentType, type MouseEvent } from "react";
import { HoloCard } from "@/components/holo/card";
import { plainClick } from "@/components/site/links";
import type { ExperienceItem, ExperienceLabels } from "./experience-types";
import type { ExperienceWindowProps } from "./experience-window";
import styles from "./home.module.css";

/**
 * The latest experiences. Each card is a link to the experience's page, which
 * is where it goes without JavaScript, in a new tab or with a modifier; a
 * plain click opens the window instead, downloaded the first time.
 */
export function ExperienceList({ items, labels }: { items: ExperienceItem[]; labels: ExperienceLabels }) {
  const [open, setOpen] = useState<string | null>(null);
  const [Window, setWindow] = useState<ComponentType<ExperienceWindowProps> | null>(null);
  const loading = useRef<Promise<void> | null>(null);

  const onClickCapture = (event: MouseEvent<HTMLElement>) => {
    const link = (event.target as Element).closest("a");
    const item = items.find((entry) => link?.getAttribute("href") === entry.href);
    if (!item || !plainClick(event)) return;
    event.preventDefault();
    loading.current ??= import("./experience-window").then(
      (module) => setWindow(() => module.ExperienceWindow),
      (error) => {
        loading.current = null;
        throw error;
      },
    );
    loading.current.then(
      () => setOpen(item.slug),
      () => window.location.assign(item.href),
    );
  };

  const current = items.find((item) => item.slug === open) ?? null;

  return (
    <>
      <ol className={styles.experiences} onClickCapture={onClickCapture}>
        {items.map((item) => (
          <li key={item.slug}>
            <HoloCard title={item.company} href={item.href} className={styles.experience}>
              <p className={styles.role}>{item.role}</p>
              <p className={styles.period}>
                {item.current && <span className={styles.now} aria-hidden="true" />}
                {item.period}
              </p>
              <p className={styles.summary}>{item.summary}</p>
              {item.figure && (
                <p className={styles.figure}>
                  <strong>{item.figure.value}</strong>
                  <span>{item.figure.label}</span>
                </p>
              )}
              <ul className={styles.stack}>
                {item.tech.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
              <p className={styles.more} aria-hidden="true">
                {labels.details}
              </p>
            </HoloCard>
          </li>
        ))}
      </ol>
      {Window && <Window item={current} labels={labels} onClose={() => setOpen(null)} />}
    </>
  );
}
