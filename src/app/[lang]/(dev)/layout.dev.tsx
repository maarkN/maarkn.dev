import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Internal pages: each reference dresses itself (holo/, the backoffice's
 * primitives; n1/, the site's). Never part of production: see
 * `pageExtensions` in next.config.ts.
 */
export default function DevLayout({ children }: LayoutProps<"/[lang]">) {
  return children;
}
