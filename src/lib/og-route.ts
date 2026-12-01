import { defaultLocale, getDictionary, hasLocale, type Dictionary, type Locale } from "@/i18n/config";
import { OG_CONTENT_TYPE, OG_SIZE, siteOgImage, type SiteOgCard } from "@/lib/og";
import { site } from "@/lib/site";

/**
 * What an `opengraph-image.tsx` of the site exports, built from one function
 * that says what its card shows. The alternative text is in the language of
 * the address and names what the card says (`site.meta.imageAlt`), so the
 * image has one id, `card`. The home's image is `/<lang>/opengraph-image/card`,
 * the one address written by hand (the JSON-LD's, `src/lib/seo.ts`). A page
 * inside a route group (`(site)`, `(terminal)`) gets a suffix Next derives
 * from the group, as in `/<lang>/projects/opengraph-image-1mzz6y/card`:
 * take its address from the page's `og:image`, never by hand.
 */
export const OG_IMAGE_ID = "card";

type RouteParams = { lang: string; slug?: string };

export type CardInput = { locale: Locale; slug: string; dict: Dictionary };

/** The parts of a card that do not depend on the page. */
export type CardContent = Omit<SiteOgCard, "locale" | "byline">;

async function resolve(params: RouteParams | Promise<RouteParams>) {
  const { lang, slug = "" } = await params;
  const locale: Locale = hasLocale(lang) ? lang : defaultLocale;
  return { locale, slug, dict: await getDictionary(locale) };
}

async function card(input: CardInput, build: (input: CardInput) => Promise<CardContent> | CardContent) {
  const content = await build(input);
  return {
    ...content,
    locale: input.locale,
    byline: `${site.name} · ${input.dict.site.meta.jobTitle}`,
  } satisfies SiteOgCard;
}

export function siteCard(build: (input: CardInput) => Promise<CardContent> | CardContent) {
  async function generateImageMetadata({ params }: { params: RouteParams | Promise<RouteParams> }) {
    const input = await resolve(params);
    const { title } = await card(input, build);
    return [
      {
        id: OG_IMAGE_ID,
        alt: input.dict.site.meta.imageAlt.replace("{title}", title),
        size: OG_SIZE,
        contentType: OG_CONTENT_TYPE,
      },
    ];
  }

  async function Image({ params }: { params: Promise<RouteParams> }) {
    return siteOgImage(await card(await resolve(params), build));
  }

  return { generateImageMetadata, Image };
}
