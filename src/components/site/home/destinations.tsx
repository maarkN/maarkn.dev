"use client";

import { useEffect, useState } from "react";
import { HoloButton } from "@/components/holo/button";
import { DESTINATION_KEYS, type DestinationKey } from "@/lib/site/home";
import styles from "./home.module.css";

/**
 * The countries of "About me". Pointing at one, focusing it or choosing it
 * lights it on the globe and draws the route from Goiânia: the same for the
 * pointer and the keyboard. The globe is the server's drawing, with every
 * route in it; this only says which one is on (`data-active` on its group).
 * Without the globe, or without JavaScript, they are still a list.
 */
export function Destinations({
  section,
  label,
  names,
}: {
  /** The section that holds the globe. */
  section: string;
  label: string;
  names: Record<DestinationKey, string>;
}) {
  const [chosen, setChosen] = useState<DestinationKey | null>(null);
  const [pointed, setPointed] = useState<DestinationKey | null>(null);
  const [focused, setFocused] = useState<DestinationKey | null>(null);
  const active = pointed ?? focused ?? chosen;

  useEffect(() => {
    const places = document.querySelectorAll<SVGElement>(`#${section} [data-place]`);
    for (const place of places) place.toggleAttribute("data-active", place.dataset.place === active);
  }, [section, active]);

  return (
    <ul className={styles.destinations} aria-label={label}>
      {DESTINATION_KEYS.map((key) => (
        <li key={key}>
          <HoloButton
            size="sm"
            pressed={chosen === key}
            onClick={() => setChosen((before) => (before === key ? null : key))}
            onPointerEnter={() => setPointed(key)}
            onPointerLeave={() => setPointed(null)}
            onFocus={() => setFocused(key)}
            onBlur={() => setFocused(null)}
          >
            {names[key]}
          </HoloButton>
        </li>
      ))}
    </ul>
  );
}
