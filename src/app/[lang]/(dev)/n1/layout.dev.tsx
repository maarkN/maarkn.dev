import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NoticeOutlet } from "@/components/n1/kit/notice";
import { n1FontVars } from "../../../n1-fonts";
import "../../../n1.css";

export const metadata: Metadata = {
  title: "N1",
};

/** The N1 reference, dressed as the public site is. */
export default function N1Layout({ children }: { children: ReactNode }) {
  return (
    <main id="content" tabIndex={-1} className={`n1-root ${n1FontVars}`}>
      {children}
      <NoticeOutlet />
    </main>
  );
}
