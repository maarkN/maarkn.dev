import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Internal pages: each reference dresses itself in its page (holo/, the
 * backoffice's primitives; n1/, the site's), with no layout of its own: a
 * layout that exists only in development breaks the type check of a
 * production build run after `pnpm dev` (the generated route types differ).
 * Never part of production: see `pageExtensions` in next.config.ts.
 */
export default function DevLayout({ children }: LayoutProps<"/[lang]">) {
  return children;
}
