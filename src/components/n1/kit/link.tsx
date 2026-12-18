import clsx from "clsx";
import Link from "next/link";
import type { AnchorHTMLAttributes, ComponentProps } from "react";
import { Icon } from "./icon";
import styles from "./kit.module.css";

/** A link inside running text, to a page of the site: underlined, in the surface's orange. */
export function InlineLink({ className, ...props }: ComponentProps<typeof Link>) {
  return <Link className={clsx(styles.inline, className)} {...props} />;
}

/**
 * A link inside running text to another site, which opens apart and says so
 * with the arrow. `newTabLabel` ("abre em outra aba") is read after the words.
 */
export function InlineAnchor({
  className,
  children,
  newTabLabel,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { newTabLabel?: string }) {
  const external = props.target === "_blank";
  return (
    <a className={clsx(styles.inline, className)} rel={external ? "noopener noreferrer" : undefined} {...props}>
      {children}
      {external && (
        <>
          <Icon name="ne" />
          {newTabLabel && <span className="sr-only"> ({newTabLabel})</span>}
        </>
      )}
    </a>
  );
}
