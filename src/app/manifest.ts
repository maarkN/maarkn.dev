import type { MetadataRoute } from "next";
import { APP_COLOR } from "@/lib/brand";
import { AUTHOR, SITE_NAME } from "@/lib/seo";

/**
 * What a phone uses when the site is installed: name, icons and the colours
 * of the splash and the bar. One manifest for both languages (its address has
 * no language), so it says only names, and it opens at `/`, where the proxy
 * picks the language as for any visit (the cookie, then the browser's). The
 * colour is the top of N1, the site's one look, which the boot script also
 * gives the browser's bar on every page (src/lib/theme-boot.ts).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${AUTHOR} · ${SITE_NAME}`,
    short_name: SITE_NAME,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: APP_COLOR,
    theme_color: APP_COLOR,
    icons: [
      { src: "/favicon/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/favicon/android-chrome-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/favicon/android-chrome-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/favicon/maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
