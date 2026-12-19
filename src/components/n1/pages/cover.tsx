import clsx from "clsx";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Kicker } from "@/components/n1/kit/kicker";
import { antonWidth } from "@/lib/n1/figures";
import styles from "./page.module.css";

export type TrailStep = { label: string; href?: string; lang?: string };

/**
 * Where the page is, and the way back: every step but the last is a link; the
 * last is the page itself (`aria-current`). Named by the dictionaries ("Path").
 */
export function Trail({ label, steps }: { label: string; steps: readonly TrailStep[] }) {
  return (
    <nav aria-label={label} className={styles.trail}>
      <ol>
        {steps.map((step, i) =>
          step.href && i < steps.length - 1 ? (
            <li key={step.href}>
              <Link href={step.href} lang={step.lang}>
                {step.label}
              </Link>
            </li>
          ) : (
            <li key={`${step.label}-${i}`} aria-current="page" lang={step.lang}>
              {step.label}
            </li>
          ),
        )}
      </ol>
    </nav>
  );
}

/**
 * The opening of an inner page, on the dark ground under the top: its path,
 * its kicker, its one `h1` (which takes the focus after a navigation,
 * page-passage.tsx) and its lead, then whatever the page puts there (actions,
 * the numbers). `long` is for a title that is a name or a sentence.
 */
export function PageCover({
  trail,
  kicker,
  title,
  titleLang,
  long = false,
  lead,
  leadLang,
  className,
  frameClassName,
  children,
}: {
  trail?: ReactNode;
  kicker?: ReactNode;
  title: ReactNode;
  titleLang?: string;
  long?: boolean;
  lead?: ReactNode;
  leadLang?: string;
  className?: string;
  frameClassName?: string;
  children?: ReactNode;
}) {
  return (
    <header className={clsx(styles.cover, className)}>
      <div className={clsx("frame", frameClassName)}>
        {trail}
        {kicker && <Kicker>{kicker}</Kicker>}
        <h1 tabIndex={-1} className={styles.title} data-long={long || undefined} lang={titleLang}>
          {title}
        </h1>
        {lead && (
          <p className={clsx("lead", styles.lead)} lang={leadLang}>
            {lead}
          </p>
        )}
        {children}
      </div>
    </header>
  );
}

/** A big value with its "+" in orange, as the prototype writes "6+". */
export function Figure({ value }: { value: string }) {
  const plus = value.endsWith("+");
  return plus ? (
    <>
      {value.slice(0, -1)}
      <em>+</em>
    </>
  ) : (
    <>{value}</>
  );
}

/**
 * The box of a figure, its width in Anton (`antonWidth`): the label beside it
 * keeps its place while a fallback draws the figure (page.module.css,
 * `.numbers dd`).
 */
function figureBox(value: string): CSSProperties | undefined {
  const width = antonWidth(value);
  return width === null ? undefined : ({ "--figure": width, "--chars": [...value].length } as CSSProperties);
}

/**
 * Numbers in a row, big (chapters.css, `.numbers`): a list of terms, the
 * label read before the value. `label` names the list.
 */
export function Numbers({
  label,
  items,
  className,
}: {
  label: string;
  items: readonly { key: string; value: string; label: ReactNode }[];
  className?: string;
}) {
  return (
    <dl
      aria-label={label}
      className={clsx(styles.numbers, className)}
      style={{ "--count": items.length } as CSSProperties}
    >
      {items.map((item) => (
        <div key={item.key} data-number={item.key}>
          <dt>{item.label}</dt>
          <dd style={figureBox(item.value)}>
            <Figure value={item.value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
