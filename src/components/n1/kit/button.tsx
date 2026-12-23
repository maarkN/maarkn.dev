import clsx from "clsx";
import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import type { IconName } from "@/lib/n1/icons";
import { Icon } from "./icon";
import styles from "./kit.module.css";

/**
 * `primary`: the one action of a place (orange). `ghost`: the one next to it.
 * `light`: solid light, the size of the top. `text`: words and an icon, no box.
 */
export type ButtonVariant = "primary" | "ghost" | "light" | "text";

type Look = {
  variant?: ButtonVariant;
  /** 44px high instead of the section's height: a control inside a card or a window. */
  compact?: boolean;
  /** An icon after the words; `iconBefore` puts it first. */
  icon?: IconName;
  iconBefore?: boolean;
};

export function buttonClass({ variant = "ghost", compact = false }: Look, className?: string) {
  return clsx(styles.button, styles[variant], compact && styles.compact, className);
}

function Content({ icon, iconBefore, children }: Pick<Look, "icon" | "iconBefore"> & { children: ReactNode }) {
  return (
    <>
      {icon && iconBefore && <Icon name={icon} />}
      {children}
      {icon && !iconBefore && <Icon name={icon} />}
    </>
  );
}

/** An action. */
export function Button({
  variant,
  compact,
  icon,
  iconBefore,
  className,
  type = "button",
  children,
  ...props
}: Look & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={buttonClass({ variant, compact }, className)} {...props}>
      <Content icon={icon} iconBefore={iconBefore}>
        {children}
      </Content>
    </button>
  );
}

/** A link to a page of the site that looks like a button. */
export function ButtonLink({
  variant,
  compact,
  icon,
  iconBefore,
  className,
  children,
  ...props
}: Look & ComponentProps<typeof Link>) {
  return (
    <Link className={buttonClass({ variant, compact }, className)} {...props}>
      <Content icon={icon} iconBefore={iconBefore}>
        {children}
      </Content>
    </Link>
  );
}

/** A button-looking link to a file or another document (the CV, a profile). */
export function ButtonAnchor({
  variant,
  compact,
  icon,
  iconBefore,
  className,
  children,
  ...props
}: Look & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a className={buttonClass({ variant, compact }, className)} {...props}>
      <Content icon={icon} iconBefore={iconBefore}>
        {children}
      </Content>
    </a>
  );
}

/**
 * A round button with an icon only. `label` names it for whoever does not see
 * the icon, and comes from the dictionaries. `pressed` makes it a toggle.
 */
export function IconButton({
  icon,
  label,
  pressed,
  small = false,
  className,
  type = "button",
  ...props
}: {
  icon: IconName;
  label: string;
  pressed?: boolean;
  small?: boolean;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label" | "aria-pressed">) {
  return (
    <button
      type={type}
      className={clsx(styles.circle, small && styles.circleSmall, className)}
      aria-label={label}
      aria-pressed={pressed}
      {...props}
    >
      <Icon name={icon} />
    </button>
  );
}
