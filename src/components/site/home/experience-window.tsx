"use client";

import { HoloDialog } from "@/components/holo/dialog";
import { BeamLink } from "@/components/holo/link";
import type { ExperienceItem, ExperienceLabels } from "./experience-types";
import styles from "./home.module.css";

export type ExperienceWindowProps = {
  item: ExperienceItem | null;
  labels: ExperienceLabels;
  onClose: () => void;
};

/** An experience in a window: context, what was led, highlights and the outcome. */
export function ExperienceWindow({ item, labels, onClose }: ExperienceWindowProps) {
  return (
    <HoloDialog open={item !== null} onClose={onClose} title={item?.company ?? ""} closeLabel={labels.close} width={760}>
      {item && (
        <div className={styles.windowBody}>
          <p className={styles.role}>{item.role}</p>
          <p className={styles.period}>{item.period}</p>
          {item.detail && (
            <>
              <p className={styles.windowLead}>{item.detail.tagline}</p>
              <h3>{labels.context}</h3>
              <p>{item.detail.context}</p>
              <h3>{labels.responsibilities}</h3>
              <ul>
                {item.detail.responsibilities.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <h3>{labels.achievements}</h3>
              <ul>
                {item.detail.achievements.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <h3>{labels.outcome}</h3>
              <p>{item.detail.outcome}</p>
            </>
          )}
          <p className={styles.windowLinks}>
            <BeamLink href={item.href}>{labels.page}</BeamLink>
            <BeamLink href={labels.allHref}>{labels.all}</BeamLink>
          </p>
        </div>
      )}
    </HoloDialog>
  );
}
