"use client";

import clsx from "clsx";
import { useState, type MouseEvent, type ReactNode } from "react";
import { useHydrated } from "@/components/n1/chrome/hydrated";
import { Accordion } from "@/components/n1/kit/accordion";
import { Button, IconButton } from "@/components/n1/kit/button";
import { ChipGroup } from "@/components/n1/kit/chip";
import { notify } from "@/components/n1/kit/notice";
import { ALL_GROUPS, firstFilter, firstRoute, groupShown, type TalkMethod } from "@/lib/n1/talk";
import styles from "./talk.module.css";

/** A route as the server drew it: the pieces are HTML already, the client only shows and hides them. */
export type DocRoute = {
  id: string;
  method: TalkMethod;
  /** The mock response: its status code and text, the JSON that is copied. */
  code: number;
  status: string;
  json: string;
  summary: ReactNode;
  body: ReactNode;
  response: ReactNode;
};

export type DocGroup = { id: string; label: string; routes: DocRoute[] };

export type DocLabels = {
  label: string;
  filters: string;
  all: string;
  run: string;
  clear: string;
  mock: string;
  copy: string;
  copied: string;
  copyBlocked: string;
};

/**
 * Copies the mock response. When the browser refuses the clipboard, the JSON
 * on the page is selected and copied the old way; when that is refused too,
 * it stays selected, for Ctrl+C, and the notice says so (spec site-home,
 * "Cópia do JSON bloqueada").
 */
export async function copyJson(json: string, pre: Element | null, labels: Pick<DocLabels, "copied" | "copyBlocked">) {
  try {
    await navigator.clipboard.writeText(json);
    notify(labels.copied);
    return true;
  } catch {
    const selection = window.getSelection();
    if (pre && selection) {
      const range = document.createRange();
      range.selectNodeContents(pre);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    if (copied) selection?.removeAllRanges();
    notify(copied ? labels.copied : labels.copyBlocked);
    return copied;
  }
}

/**
 * The Talk+ API reference (D11), in the vocabulary of Swagger UI: endpoint
 * groups to filter, one route open at a time, a colour per method, and "try
 * it out" that only shows the route's mock response. Every route is in the
 * server's HTML and opens without JavaScript (a `<details>` each). The HTML
 * is laid out as the first filter, the prototype's, shows it: only the first
 * group, its title for a screen reader, while the filters and "Executar
 * exemplo" keep their place unseen (`data-js`) until the page answers
 * (`data-ready`). So hydrating changes only their visibility, and an anchor
 * or a scroll restored below Talk+ lands where it was aimed. Without
 * JavaScript (`scripting: none`), every group shows under its title, and
 * nothing is kept for the controls that never come.
 */
export function ApiDoc({
  groups,
  labels,
  children,
}: {
  groups: DocGroup[];
  labels: DocLabels;
  /** The heading and the notice, from the server. */
  children: ReactNode;
}) {
  const hydrated = useHydrated();
  const [filter, setFilter] = useState<string>(() => firstFilter(groups));
  const [open, setOpen] = useState<string | null>(() => firstRoute(groups, firstFilter(groups)));
  const [ran, setRan] = useState<ReadonlySet<string>>(() => new Set());
  /** Each choice of filter draws the routes again, which then come in (`data-changed`). */
  const [round, setRound] = useState(0);
  const [said, setSaid] = useState("");

  const options = [
    { value: ALL_GROUPS, label: labels.all },
    ...groups.map((group) => ({ value: group.id, label: group.label })),
  ];

  const choose = (value: string) => {
    setFilter(value);
    setOpen(firstRoute(groups, value));
    setRan(new Set());
    setSaid("");
    setRound((n) => n + 1);
  };

  const toggled = (id: string, isOpen: boolean) => {
    if (isOpen) setOpen(id);
    else setOpen((current) => (current === id ? null : current));
  };

  const run = (route: DocRoute) => {
    const next = new Set(ran);
    if (next.has(route.id)) {
      next.delete(route.id);
      setSaid("");
    } else {
      next.add(route.id);
      setSaid(`${route.code} ${route.status} · ${labels.mock}`);
    }
    setRan(next);
  };

  const copy = (route: DocRoute) => (event: MouseEvent<HTMLButtonElement>) =>
    void copyJson(route.json, event.currentTarget.closest("[data-response]")?.querySelector("pre") ?? null, labels);

  return (
    <div
      className={styles.doc}
      role="region"
      aria-label={labels.label}
      data-talk-doc=""
      data-ready={hydrated ? "" : undefined}
    >
      {children}
      <div className={styles.filters} data-js="">
        <ChipGroup label={labels.filters} options={options} value={filter} onChange={choose} />
      </div>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {said}
      </p>
      <div
        key={round}
        className={styles.groups}
        data-all={filter === ALL_GROUPS ? "" : undefined}
        data-changed={round > 0 ? "" : undefined}
      >
        {groups.map((group) => (
          <div key={group.id} className={styles.group} data-off={groupShown(filter, group.id) ? undefined : ""}>
            <h3 id={`talk-group-${group.id}`} className={styles.groupTitle}>
              {group.label}
            </h3>
            <div className={styles.rows}>
              {group.routes.map((route) => {
                const done = ran.has(route.id);
                return (
                  <Accordion
                    key={route.id}
                    name="talk-route"
                    open={open === route.id}
                    onToggle={(isOpen) => toggled(route.id, isOpen)}
                    className={clsx(styles.endpoint, styles[route.method])}
                    summaryClassName={styles.summary}
                    summary={route.summary}
                  >
                    {route.body}
                    <div className={styles.tryRow}>
                      <Button
                        variant="text"
                        icon={done ? "close" : "play"}
                        iconBefore
                        className={styles.try}
                        data-js=""
                        onClick={() => run(route)}
                      >
                        {done ? labels.clear : labels.run}
                      </Button>
                    </div>
                    {done && (
                      <div className={styles.response} data-response="">
                        <div className={styles.responseHead}>
                          <p>
                            <strong>{route.code}</strong> {route.status} · {labels.mock}
                          </p>
                          <IconButton icon="copy" label={labels.copy} className={styles.copy} onClick={copy(route)} />
                        </div>
                        {route.response}
                      </div>
                    )}
                  </Accordion>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
