"use client";

import { toggleSound, useSound } from "@/components/n1/sound/sound";
import type { N1Labels } from "./labels";
import styles from "./chrome.module.css";

/**
 * The top's sound button: seven bars and "Som off" / "Som on". Pressed while
 * the music plays, whoever turned it on (here or the Playlist). Its name stays
 * "Som" ("Sound"), the start of the words seen, and the state is the press: a
 * name that said "on" too would say it twice. Without audio, the name is that.
 */
export function SoundButton({ labels }: { labels: N1Labels["sound"] }) {
  const { status } = useSound();
  const on = status === "on";
  const words = status === "unavailable" ? labels.unavailable : on ? labels.on : labels.off;
  return (
    <button
      type="button"
      className={styles.sound}
      aria-label={status === "unavailable" ? labels.unavailable : labels.name}
      aria-pressed={on}
      aria-busy={status === "loading" || undefined}
      data-js=""
      onClick={() => void toggleSound()}
    >
      <i className={styles.wave} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
      </i>
      <span className={styles.soundWords}>{words}</span>
    </button>
  );
}
