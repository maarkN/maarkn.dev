import type { MetadataRoute } from "next";
import { ICON_COLORS } from "@/lib/brand";
import { AUTHOR, SITE_NAME } from "@/lib/seo";

/**
 * What a phone uses when the site is installed: name, icons and the colours
 * of the splash and the bar. One manifest for both languages (its address has
 * no language), so it says only names, and it opens at `/`, where the proxy
 * picks the language as for any visit (the cookie, then the browser's). The
 * colour is the soft dark theme's page, the icons' plate: an installed app
 * shows it before the page decides the theme, and the page then paints the
 * bar with its own (`siteThemeBootScript`).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${AUTHOR} · ${SITE_NAME}`,
    short_name: SITE_NAME,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: ICON_COLORS.plate,
    theme_color: ICON_COLORS.plate,
    icons: [
      { src: "/favicon/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/favicon/android-chrome-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/favicon/android-chrome-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/favicon/maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
