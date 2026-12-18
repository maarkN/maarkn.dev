import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteThemeSync } from "@/components/site-theme";
import { siteFontVars } from "../../../site-fonts";
import "../../../site.css";

export const metadata: Metadata = {
  title: "Holo",
};

/** The hologram reference, dressed as the backoffice and the old site are. */
export default function HoloLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`site-root ${siteFontVars}`}>
      <SiteThemeSync />
      {children}
    </div>
  );
}
