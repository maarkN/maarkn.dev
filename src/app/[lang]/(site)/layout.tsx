import { notFound } from "next/navigation";
import { Footer } from "@/components/n1/chrome/footer";
import { n1Labels } from "@/components/n1/chrome/labels";
import { Masthead } from "@/components/n1/chrome/masthead";
import { ChromeHosts } from "@/components/n1/chrome/hosts";
import { N1PageTransition } from "@/components/n1/chrome/page-transition";
import { RadioTrigger } from "@/components/n1/chrome/radio-trigger";
import styles from "@/components/n1/chrome/chrome.module.css";
import { PagePassage } from "@/components/site/page-passage";
import { getDictionary, hasLocale } from "@/i18n/config";
import { n1FontVars } from "../../n1-fonts";
import "../../n1.css";

/**
 * Every page of the site, in N1's chrome (spec `site-chrome`): the skip link,
 * the top, the page, the foot and the Rádio button, with what happens between
 * pages (focus, scroll, the place the CLI version returns to). The chrome does
 * not remount between pages, so the sound keeps playing. The site's faces and
 * tokens are N1's only (T5): the backoffice's themes (`site.css`) stay out.
 */
export default async function SiteLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const labels = n1Labels(dict.site);

  return (
    <div className={`${n1FontVars} ${styles.shell}`}>
      <a href="#content" className={`n1-root n1-island ${styles.skip}`}>
        {labels.skip}
      </a>
      <Masthead locale={lang} labels={labels} />
      {/* After the top, outside it (its backdrop filter would hold a fixed
          button inside): on the phone the button is drawn in the top, and the
          focus reaches it there. */}
      <RadioTrigger locale={lang} label={labels.radio.label} radio={labels.radioWindow} />
      <N1PageTransition>{children}</N1PageTransition>
      <Footer locale={lang} labels={labels} />
      <ChromeHosts locale={lang} labels={labels} />
      <PagePassage />
    </div>
  );
}
