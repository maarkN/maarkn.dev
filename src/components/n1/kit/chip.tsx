"use client";
import clsx from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import styles from "./kit.module.css";

/** A filter or an option, pressed or not. */
export function Chip({
  pressed,
  count,
  className,
  type = "button",
  children,
  ...props
}: {
  pressed?: boolean;
  /** How many there are behind it, after the words. */
  count?: number;
  children: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-pressed">) {
  return (
    <button type={type} className={clsx(styles.chip, className)} aria-pressed={pressed} {...props}>
      {children}
      {count !== undefined && <span className={styles.chipCount}>{count}</span>}
    </button>
  );
}

export type ChipOption<T extends string> = { value: T; label: ReactNode; count?: number };

/**
 * One choice among a few (the filters of the Trajectory, of the API routes):
 * each chip is a toggle button, and exactly one is pressed. Pressing the one
 * already pressed keeps it. `label` names the group, from the dictionaries.
 */
export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: readonly ChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={clsx(styles.chips, className)}>
      {options.map((option) => (
        <Chip
          key={option.value}
          pressed={option.value === value}
          count={option.count}
          onClick={() => {
            if (option.value !== value) onChange(option.value);
          }}
        >
          {option.label}
        </Chip>
      ))}
    </div>
  );
}
