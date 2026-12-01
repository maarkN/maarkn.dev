"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { HoloButton } from "@/components/holo/button";
import { BeamLink } from "@/components/holo/link";
import { TechName } from "@/components/tech/tech-name";
import styles from "./home.module.css";

export type TechRef = { name: string; href: string };
export type TechTool = { name: string; years: string | null; projects: number[]; companies: number[] };
export type TechGroup = { key: string; name: string; caption: string; tools: TechTool[] };

/**
 * The technologies, by group, with the years of use and never a grade.
 * Choosing one says where it went: the projects and the companies, with
 * links, or that it is everyday practice. Every group is in the HTML; without
 * JavaScript they are read one after the other, without the choosing.
 */
export function TechExplorer({
  groups,
  projects,
  companies,
  labels,
}: {
  groups: TechGroup[];
  /** Everything a tool can point at, referred to by index. */
  projects: TechRef[];
  companies: TechRef[];
  labels: { groups: string; projects: string; companies: string; daily: string };
}) {
  const base = useId();
  const list = useRef<HTMLDivElement>(null);
  const [group, setGroup] = useState(0);
  const [tool, setTool] = useState(0);
  const chosen = groups[group]?.tools[tool] ?? null;

  const selectGroup = (index: number) => {
    setGroup(index);
    setTool(0);
  };

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = { ArrowRight: group + 1, ArrowLeft: group - 1, Home: 0, End: groups.length - 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const next = (target + groups.length) % groups.length;
    selectGroup(next);
    list.current?.querySelector<HTMLElement>(`[data-group="${next}"]`)?.focus();
  };

  return (
    <div className={styles.tech}>
      <div ref={list} role="tablist" aria-label={labels.groups} className={styles.groups} onKeyDown={move}>
        {groups.map((entry, index) => (
          <HoloButton
            key={entry.key}
            size="sm"
            role="tab"
            id={`${base}-tab-${index}`}
            data-group={index}
            aria-selected={index === group}
            aria-controls={`${base}-panel-${index}`}
            tabIndex={index === group ? 0 : -1}
            onClick={() => selectGroup(index)}
          >
            {entry.name}
          </HoloButton>
        ))}
      </div>

      {groups.map((entry, index) => (
        <div
          key={entry.key}
          role="tabpanel"
          id={`${base}-panel-${index}`}
          aria-labelledby={`${base}-tab-${index}`}
          data-selected={index === group ? "" : undefined}
          className={styles.group}
        >
          <h3 className={styles.groupName}>{entry.name}</h3>
          <p className={styles.caption}>{entry.caption}</p>
          <ul className={styles.tools}>
            {entry.tools.map((item, i) => (
              <li key={item.name}>
                <HoloButton
                  size="sm"
                  pressed={index === group && i === tool}
                  aria-controls={`${base}-detail`}
                  onClick={() => setTool(i)}
                >
                  <TechName name={item.name} />
                  {item.years && <span className={styles.years}>{item.years}</span>}
                </HoloButton>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <div id={`${base}-detail`} className={styles.toolDetail} aria-live="polite">
        {chosen && (
          <>
            <h3>
              <TechName name={chosen.name} />
            </h3>
            {chosen.projects.length === 0 && chosen.companies.length === 0 ? (
              <p>{labels.daily}</p>
            ) : (
              <>
                {chosen.projects.length > 0 && (
                  <>
                    <h4>{labels.projects}</h4>
                    <ul className={styles.uses}>
                      {chosen.projects.map((i) => (
                        <li key={i}>
                          <BeamLink href={projects[i]!.href}>{projects[i]!.name}</BeamLink>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {chosen.companies.length > 0 && (
                  <>
                    <h4>{labels.companies}</h4>
                    <ul className={styles.uses}>
                      {chosen.companies.map((i) => (
                        <li key={i}>
                          <BeamLink href={companies[i]!.href}>{companies[i]!.name}</BeamLink>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
