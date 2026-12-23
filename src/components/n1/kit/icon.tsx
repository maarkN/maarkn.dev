import clsx from "clsx";
import { ICON_PATHS, iconStroke, type IconName } from "@/lib/n1/icons";
import styles from "./kit.module.css";

/**
 * An icon of N1, 1.25em square in the colour of the text. Always decoration:
 * what it means is said by the words next to it or by the control's label.
 */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      className={clsx(styles.icon, className)}
      data-icon={name}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={iconStroke(name)}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
