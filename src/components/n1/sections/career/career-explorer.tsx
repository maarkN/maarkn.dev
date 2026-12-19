"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { useHydrated } from "@/components/n1/chrome/hydrated";
import { Button } from "@/components/n1/kit/button";
import { ChipGroup } from "@/components/n1/kit/chip";
import { motionReduced } from "@/components/n1/kit/motion-preference";
import { measure, useScene } from "@/components/n1/motion";
import { SHOWN, twoDigits, type CareerGroup } from "@/lib/n1/career-groups";
import { journey } from "@/lib/n1/motion/career";
import styles from "./career.module.css";

export type ExplorerGroup = {
  group: CareerGroup;
  count: number;
  label: string;
  /** "Ver todas as experiências (10)", with its count. */
  more: string;
  /** The rows, rendered on the server. */
  items: ReactNode[];
};

/**
 * The moving part of Trajetória. Every group is in the HTML; this shows the
 * one chosen (`data-current`) and, until "see all", its first three rows
 * (career.module.css). A change of filter is said in a live region, and the
 * group it brings rises into place; "show less" brings the start of
 * Trajetória back to the screen. The orange line
 * fills as the list is read (a scene of the motion engine, `transform` only),
 * and is full with reduced motion and in the server's HTML.
 *
 * The filters are in the HTML from the start, invisible until the page
 * answers, so nothing moves when they appear; without JavaScript a style in
 * `<noscript>` (career.tsx) takes them away and shows every group with its
 * name.
 */
export function CareerExplorer({
  groups,
  labels,
  head,
  cv,
}: {
  groups: ExplorerGroup[];
  labels: { filters: string; shown: string; less: string };
  head: ReactNode;
  cv: ReactNode;
}) {
  const hydrated = useHydrated();
  const [active, setActive] = useState<CareerGroup>(groups[0]?.group ?? "career");
  const [all, setAll] = useState(false);
  // A filter was used: from then on the group it shows rises into place (career.module.css).
  const [changed, setChanged] = useState(false);
  const [said, setSaid] = useState("");
  const track = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const listId = useId();
  const current = groups.find((group) => group.group === active) ?? groups[0];

  useScene(track, {
    read: (frame) => (frame.reduced || !track.current ? 1 : journey(measure(track.current), frame.vh)),
    write: (fill) => {
      if (line.current) line.current.style.transform = `scaleY(${fill.toFixed(4)})`;
    },
  });

  const choose = (group: CareerGroup) => {
    const chosen = groups.find((option) => option.group === group);
    if (!chosen) return;
    setActive(group);
    setAll(false);
    setChanged(true);
    setSaid(labels.shown.replace("{group}", chosen.label).replace("{count}", String(chosen.count)));
  };

  const toggleAll = () => {
    if (!all) {
      setAll(true);
      return;
    }
    setAll(false);
    document.getElementById("career")?.scrollIntoView({ block: "start", behavior: motionReduced() ? "instant" : "smooth" });
  };

  return (
    <div className={styles.layout} data-ready={hydrated ? "" : undefined}>
      <div className={styles.head}>
        {head}
        {groups.length > 1 && (
          <ChipGroup
            label={labels.filters}
            className={styles.filters}
            value={active}
            onChange={choose}
            options={groups.map((group) => ({
              value: group.group,
              label: (
                <>
                  {group.label}
                  <sup className={styles.count} aria-hidden="true">
                    {twoDigits(group.count)}
                  </sup>
                  <span className="sr-only"> ({group.count})</span>
                </>
              ),
            }))}
          />
        )}
        {cv}
      </div>
      <div className={styles.body}>
        <div
          ref={track}
          id={listId}
          className={styles.track}
          data-all={all ? "" : undefined}
          data-changed={changed ? "" : undefined}
        >
          <span ref={line} className={styles.line} aria-hidden="true" />
          {groups.map((group) => (
            <div
              key={group.group}
              className={styles.group}
              data-list={group.group}
              data-current={group.group === current?.group ? "" : undefined}
            >
              <h3 className={styles.groupName}>{group.label}</h3>
              <ol className={styles.list}>{group.items}</ol>
            </div>
          ))}
        </div>
        {current && current.count > SHOWN && (
          <Button
            variant="text"
            className={styles.toggle}
            icon={all ? "up" : "down"}
            aria-expanded={all}
            aria-controls={listId}
            onClick={toggleAll}
          >
            {all ? labels.less : current.more}
          </Button>
        )}
        <p className="sr-only" role="status">
          {said}
        </p>
      </div>
    </div>
  );
}
