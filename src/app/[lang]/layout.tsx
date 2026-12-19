import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "../lang-globals.css";
import { documentFontVars } from "../document-fonts";
import { ThemeProvider } from "@/components/theme-provider";
import { ConsoleEgg } from "@/components/dev/console-egg";
import { getDictionary, hasLocale, locales, defaultLocale, type Locale } from "@/i18n/config";
import { N1_BAR } from "@/lib/n1/motion-preference";
import { themeBootScript } from "@/lib/theme-boot";
import { SITE_URL, SITE_NAME, SITE_ICONS, AUTHOR, KEYWORDS, ogLocale, websiteLd, personLd } from "@/lib/seo";

/**
 * The browser's bar is the top of N1, the site's one look, also without
 * JavaScript; the boot script puts the CLI version's colour ahead of it on its
 * address, before the first paint. No `colorScheme`: the CLI version has a
 * light palette, and each page paints its own background.
 */
export const viewport: Viewport = {
  themeColor: N1_BAR,
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const l: Locale = hasLocale(lang) ? lang : defaultLocale;
  const { title, description } = (await getDictionary(l)).site.meta;

  return {
    metadataBase: new URL(SITE_URL),
    title: { default: title, template: "%s · maarkn.dev" },
    description,
    applicationName: SITE_NAME,
    authors: [{ name: AUTHOR, url: SITE_URL }],
    creator: AUTHOR,
    publisher: AUTHOR,
    keywords: KEYWORDS,
    category: "technology",
    formatDetection: { email: false, telephone: false, address: false },
    icons: SITE_ICONS,
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title,
      description,
      url: `/${l}`,
      locale: ogLocale[l],
      alternateLocale: locales.flatMap((other) => (other === l ? [] : [ogLocale[other]])),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      creator: "@maarkn",
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
  };
}

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export default async function LocaleLayout({
  children,
  params,
}: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const { meta } = (await getDictionary(lang)).site;

  return (
    <html
      lang={lang}
      data-theme="soft"
      data-font="caskaydia"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={documentFontVars}
    >
      <body className="min-h-dvh antialiased">
        {/* A plain <script>, not next/script: `beforeInteractive` queues inline
            code for the Next runtime, an async chunk that runs after the first
            paint. The parser runs this one before painting anything. */}
        <script id="theme-boot" dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([websiteLd(), personLd(lang, meta)]),
          }}
        />
        <ThemeProvider>
          {children}
          <ConsoleEgg />
        </ThemeProvider>
      </body>
    </html>
  );
}
