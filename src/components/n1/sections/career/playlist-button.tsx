"use client";

import { useRef, useState, type ComponentType } from "react";
import { useHydrated } from "@/components/n1/chrome/hydrated";
import { loadPart } from "@/components/n1/chrome/load-part";
import { Icon } from "@/components/n1/kit/icon";
import type { N1Words } from "../types";
import type { PlaylistArt, PlaylistWindowProps } from "./playlist-window";
import styles from "./about.module.css";

/**
 * "Playlist", next to GitHub and LinkedIn. The window and its form are
 * downloaded the first time it opens (`loadPart`); it stays mounted after
 * that, so the list of suggestions lasts while the page is open even when the
 * browser keeps nothing. Without JavaScript the button is not there
 * (about.tsx); before the page answers it holds its place, invisible.
 */
export function PlaylistButton({
  labels,
  closeLabel,
  art,
}: {
  labels: N1Words["about"]["playlist"];
  closeLabel: string;
  art: PlaylistArt;
}) {
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [Window, setWindow] = useState<ComponentType<PlaylistWindowProps> | null>(null);
  const loading = useRef(false);

  const show = () => {
    setOpen(true);
    if (Window || loading.current) return;
    loading.current = true;
    void loadPart(() => import("./playlist-window")).then((module) => {
      loading.current = false;
      if (module) setWindow(() => module.PlaylistWindow);
      else setOpen(false);
    });
  };

  return (
    <>
      <button
        type="button"
        className={`${styles.playlist} ${styles.js}`}
        aria-haspopup="dialog"
        data-ready={hydrated ? "" : undefined}
        onClick={show}
      >
        <Icon name="phones" />
        {labels.open}
      </button>
      {Window && <Window open={open} onClose={() => setOpen(false)} labels={labels} closeLabel={closeLabel} art={art} />}
    </>
  );
}
