import { defaultLocale, getDictionary, hasLocale, type Locale } from "@/i18n/config";
import { OG_CONTENT_TYPE, OG_SIZE, terminalOgImage } from "@/lib/og";
import { OG_IMAGE_ID } from "@/lib/og-route";
import { site } from "@/lib/site";

/**
 * The CLI version's card is the terminal running `whoami`: what its address
 * shows. The site's pages have the site's card.
 */
type Params = { lang: string };

export async function generateImageMetadata({ params }: { params: Params | Promise<Params> }) {
  const { lang } = await params;
  const dict = await getDictionary(hasLocale(lang) ? lang : defaultLocale);
  return [
    {
      id: OG_IMAGE_ID,
      alt: dict.site.meta.imageAlt.replace("{title}", dict.terminal.meta.title),
      size: OG_SIZE,
      contentType: OG_CONTENT_TYPE,
    },
  ];
}

export default async function Image({ params }: { params: Promise<Params> }) {
  const { lang } = await params;
  const l: Locale = hasLocale(lang) ? lang : defaultLocale;
  const dict = await getDictionary(l);
  const { motd, whoami } = dict.terminal;
  const numbers = dict.bigNumbers.items;

  return terminalOgImage({
    locale: l,
    path: "~",
    command: "whoami",
    title: site.name,
    subtitle: whoami.role,
    lines: [
      motd.location,
      motd.summary.replace("{years}", numbers.years.value).replace("{products}", numbers.projects.value),
    ],
    status: motd.status,
  });
}
