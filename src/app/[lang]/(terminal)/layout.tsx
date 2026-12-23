import { CliThemeColor } from "@/components/site-theme";
import { caskaydia } from "../../fonts";

/**
 * The CLI version's route group: only the terminal lives here. Its marker lets
 * globals.css lock the document (`html:has([data-terminal-route])`) so the
 * screen scrolls instead of the page — with or without JavaScript. The site
 * sits in `(site)` and keeps the document scrolling normally. The marker also
 * tells the browser's bar to take the CLI version's colour, and carries the
 * preloaded Cascadia Code (fonts.ts), which the rest of the site does not
 * preload (document-fonts.ts).
 */
export default function TerminalLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <div data-terminal-route="" className={`contents ${caskaydia.variable}`}>
      <CliThemeColor />
      {children}
    </div>
  );
}
