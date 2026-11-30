import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "@/i18n/config";
import { AssistantButton } from "@/components/site/assistant/assistant-button";
import { BaseMenu } from "@/components/site/base-menu";
import { chromeLabels } from "@/components/site/labels";
import { PagePassage } from "@/components/site/page-passage";
import { PageTransition } from "@/components/site/page-transition";
import { SiteRail } from "@/components/site/rail";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteTop } from "@/components/site/site-top";
import styles from "@/components/site/site.module.css";
import { SiteThemeSync } from "@/components/site-theme";
import { site } from "@/lib/site";
import { siteFontVars } from "../../site-fonts";
import "../../site.css";

/**
 * Every page of the site: skip link, top, the rail of the home's sections,
 * the page, foot, the assistant and, where the top and the rail have no room,
 * the pages and sections at the base of the screen. One layout for all of
 * them, so none of it is rebuilt on the way from one page to another: the
 * rail keeps what was found, the assistant its conversation.
 *
 * The chrome is dressed by itself (`site-island`): the pages under `(pages)`
 * still wear the CLI version's look, until their own changes redesign them. A
 * page that is already the site's (the home, `projects`) is wrapped in
 * `.site-root`.
 */
export default async function SiteLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = await getDictionary(lang);
  const labels = chromeLabels(dict.site);

  return (
    <div className={siteFontVars}>
      <SiteThemeSync />
      <a href="#content" className={`site-root site-island ${styles.skip}`}>
        {labels.skip}
      </a>
      <SiteTop locale={lang} labels={labels} available={site.available} />
      <SiteRail locale={lang} labels={labels} />
      <PageTransition>{children}</PageTransition>
      <SiteFooter locale={lang} labels={labels} channels={dict.links.links} />
      <BaseMenu locale={lang} labels={labels} />
      <AssistantButton locale={lang} labels={labels.assistant} />
      <PagePassage />
    </div>
  );
}
