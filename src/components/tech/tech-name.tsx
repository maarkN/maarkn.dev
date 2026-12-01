import clsx from "clsx";
import { techLogo } from "@/lib/tech/logos";
import sprite from "./tech-logos.svg";
import styles from "./tech.module.css";

/**
 * Where the sprite is served: a static import, so the file goes out with the
 * build under a name that carries its hash and is cached for good (`next/image`
 * static imports). Under Vitest the import is the path itself.
 */
const SPRITE: string = typeof sprite === "string" ? sprite : sprite.src;

/**
 * A technology by its name, with its logo before it when it has one. The logo
 * is decoration: hidden from assistive technology, so the name is read once,
 * drawn in the colour of the text around it, and never shown alone. Without a
 * logo, only the name, on the same line height as the others. Only markup, so
 * the server renders it, with or without JavaScript, and a client component can
 * hold it.
 *
 * The drawing comes from the sprite (`tech-logos.svg`) through `<use>`: one
 * file for every logo, fetched once, instead of each path repeated in the HTML
 * and in the page's payload.
 */
export function TechName({ name, className }: { name: string; className?: string }) {
  const logo = techLogo(name);
  return (
    <span className={clsx(styles.tech, className)} data-tech="">
      {logo && (
        <svg className={styles.logo} viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-tech-logo={logo}>
          <use href={`${SPRITE}#${logo}`} />
        </svg>
      )}
      {name}
    </span>
  );
}

/**
 * Technologies one after another, each one an item: the list says how many and
 * keeps each name apart for a screen reader. Whoever shows it gives the
 * layout, the spacing and the type (`className`): the list brings none, so no
 * rule of its own competes with theirs.
 */
export function TechList({ names, className }: { names: readonly string[]; className: string }) {
  return (
    <ul className={className}>
      {names.map((name) => (
        <li key={name}>
          <TechName name={name} />
        </li>
      ))}
    </ul>
  );
}
