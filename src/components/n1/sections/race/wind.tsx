"use client";

import clsx from "clsx";
import { useId, type CSSProperties } from "react";
import { windStyle, windValue, WIND } from "@/lib/n1/scenes/race";
import { setWind, useRace } from "./race-state";
import styles from "./race.module.css";

/**
 * The wind tunnel of the engineering lap: a range from 40 to 360 km/h in
 * steps of 5, from 180. The arrows move it by 5 and stop at the limits (the
 * browser's own range); the value is the slider's text, so a screen reader
 * says "185 km/h". The airflow around the car follows it (race-stage.tsx).
 * Without JavaScript it is not there (CSS): it would move nothing.
 */
export function WindControl({ label, unit, className }: { label: string; unit: string; className?: string }) {
  const id = useId();
  const wind = useRace((state) => state.wind);
  const text = `${wind} ${unit}`;
  return (
    <div
      className={clsx(styles.wind, className)}
      data-js=""
      data-enter=""
      style={{ "--range": `${windStyle(wind).fill}%` } as CSSProperties}
    >
      <div className={`mono ${styles.windHead}`}>
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} aria-hidden="true">
          {text}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={WIND.min}
        max={WIND.max}
        step={WIND.step}
        value={wind}
        aria-valuetext={text}
        onChange={(event) => setWind(windValue(Number(event.currentTarget.value)))}
      />
    </div>
  );
}
