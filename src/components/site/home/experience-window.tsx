"use client";

import { HoloDialog } from "@/components/holo/dialog";
import { BeamLink } from "@/components/holo/link";
import { ExperienceDetail } from "@/components/site/career/experience-detail";
import type { ExperienceItem, ExperienceLabels } from "./experience-types";
import styles from "./home.module.css";

export type ExperienceWindowProps = {
  item: ExperienceItem | null;
  labels: ExperienceLabels;
  onClose: () => void;
};

/**
 * An experience in a window, as its page and the career's window say it, with
 * the way to its page and to the whole career.
 */
export function ExperienceWindow({ item, labels, onClose }: ExperienceWindowProps) {
  return (
    <HoloDialog open={item !== null} onClose={onClose} title={item?.company ?? ""} closeLabel={labels.close} width={880}>
      {item && (
        <>
          <ExperienceDetail item={item} labels={labels} level={3} />
          <p className={styles.windowLinks}>
            <BeamLink href={item.href}>{labels.page}</BeamLink>
            <BeamLink href={labels.allHref}>{labels.all}</BeamLink>
          </p>
        </>
      )}
    </HoloDialog>
  );
}
