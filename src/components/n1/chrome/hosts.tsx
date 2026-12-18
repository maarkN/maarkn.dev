"use client";

import { RevealRoot } from "@/components/n1/motion/reveal";
import { NoticeOutlet } from "@/components/n1/kit/notice";
import type { TerminalLocale } from "@/lib/terminal/locale";
import { useN1Bar } from "./bar";
import type { N1Labels } from "./labels";
import { usePartLabels } from "./load-part";
import { OverviewHost } from "./overview";
import { SearchHost } from "./search";

/**
 * What the chrome mounts once and nobody sees until it is called: the search
 * and the Resumo windows (downloaded when they open), the page's notices, the
 * reveal of the sections, the words of the notice of a part that did not
 * load, and the colour of the browser's bar.
 */
export function ChromeHosts({ locale, labels }: { locale: TerminalLocale; labels: N1Labels }) {
  usePartLabels(labels.failed);
  useN1Bar();
  return (
    <div className="n1-root n1-island">
      <SearchHost locale={locale} labels={labels.search} />
      <OverviewHost locale={locale} labels={labels} />
      <NoticeOutlet />
      <RevealRoot />
    </div>
  );
}
