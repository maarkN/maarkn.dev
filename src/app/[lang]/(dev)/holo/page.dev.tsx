import type { Metadata } from "next";
import { SiteThemeSync } from "@/components/site-theme";
import { siteFontVars } from "../../../site-fonts";
import { Reference } from "./reference";
import "../../../site.css";

export const metadata: Metadata = {
  title: "Holo",
};

/**
 * The hologram reference: every primitive of the backoffice, every state, one
 * page, dressed as the backoffice is. Not a public screen.
 */
export default async function HoloPage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  return (
    <div className={`site-root ${siteFontVars}`}>
      <SiteThemeSync />
      <Reference lang={lang} />
    </div>
  );
}
