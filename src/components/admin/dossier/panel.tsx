"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";

/**
 * The dossier beside the list or the board: the intercepted route
 * `applications/@panel/(.)[id]` renders it over the screen that opened it, at
 * the address of the dossier, so the list keeps its filters and its scroll.
 * Closing goes back, which is where the list is. The full dossier is the same
 * address loaded as a document (a plain anchor, which the router does not
 * intercept).
 */
export function DossierPanel({
  id,
  title,
  description,
  openLabel,
  children,
}: {
  id: string;
  title: string;
  description: string;
  openLabel: string;
  /** The summary, rendered on the server. */
  children: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  // The row or card that opened it: the panel comes by a navigation, not by a
  // trigger of its own, so the focus is given back to it by hand on closing.
  // A click that does not move the focus (Safari, a script) leaves the body
  // active: then the link to this dossier on the screen below is the opener.
  const [opener] = useState<HTMLElement | null>(() => {
    if (typeof document === "undefined") return null;
    const active = document.activeElement as HTMLElement | null;
    return active && active !== document.body ? active : null;
  });
  const giveFocusBack = () =>
    (opener?.isConnected ? opener : null) ??
    document.querySelector<HTMLElement>(`a[href="/admin/applications/${CSS.escape(id)}"]`);
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) router.back();
      }}
    >
      <SheetContent
        side="right"
        className="w-full gap-0 data-[side=right]:sm:max-w-2xl"
        data-dossier-panel={id}
        onCloseAutoFocus={(event) => {
          const target = giveFocusBack();
          if (!target) return;
          event.preventDefault();
          target.focus();
        }}
      >
        <SheetHeader className="border-b border-border">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription className="text-sm">{description}</SheetDescription>
        </SheetHeader>
        {/* Scrolls on its own: a stop of the keyboard, named after the panel. */}
        <div role="region" aria-label={title} tabIndex={0} className="min-h-0 flex-1 overflow-y-auto p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {children}
        </div>
        <SheetFooter className="border-t border-border sm:flex-row sm:justify-end">
          <Button asChild>
            <a href={`/admin/applications/${encodeURIComponent(id)}`}>
              <ArrowUpRight aria-hidden="true" />
              {openLabel}
            </a>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
