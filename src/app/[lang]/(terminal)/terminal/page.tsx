import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale, defaultLocale } from "@/i18n/config";
import { pageMetadata } from "@/lib/seo";
import { CLI_PAGE } from "@/lib/site-theme";
import { TERMINAL_SEGMENT } from "@/lib/terminal/address";
import { loadTerminalData } from "@/lib/terminal/data";
import { initialOutput } from "@/components/terminal/initial-output";
import { Motd } from "@/components/terminal/motd";
import { TerminalApp } from "@/components/terminal/terminal-app";

// ISR: prerender the page and revalidate hourly instead of server-rendering on
// every request. The data loaders fall back to static content when the DB or
// the CMS is unavailable (e.g. at build time), so prerendering is safe.
export const revalidate = 3600;

/** Both palettes share the page colour; the boot script says the same with JavaScript. */
export const viewport: Viewport = { themeColor: CLI_PAGE };

/** Indexable, with an address of its own, and out of the sitemap (docs/design/site.md). */
export async function generateMetadata({
  params,
}: PageProps<"/[lang]/terminal">): Promise<Metadata> {
  const { lang } = await params;
  const l = hasLocale(lang) ? lang : defaultLocale;
  const { title, description } = (await getDictionary(l)).terminal.meta;
  return pageMetadata(l, `/${TERMINAL_SEGMENT}`, { title, description });
}

/**
 * The CLI version. The HTML already carries the MOTD, the `whoami` output and
 * a sitemap line, so crawlers and visitors without JavaScript get the bio and
 * every link; the shell adopts those lines when it hydrates.
 */
export default async function TerminalPage({ params }: PageProps<"/[lang]/terminal">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = await getDictionary(lang);
  const data = await loadTerminalData(dict, lang);

  return (
    <TerminalApp
      labels={dict.terminal}
      locale={lang}
      data={data}
      motd={<Motd labels={dict.terminal.motd} numbers={dict.bigNumbers.items} />}
      initialLines={initialOutput({ labels: dict.terminal, locale: lang, data })}
    />
  );
}
