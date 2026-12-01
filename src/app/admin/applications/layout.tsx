/**
 * The applications and their dossier. `panel` is the dossier opened from the
 * list or the board: the route `@panel/(.)[id]` intercepts the address of the
 * dossier on a navigation from there, and shows its summary beside the screen
 * that opened it. Loaded from outside, or reloaded, the address is the page.
 *
 * Next would intercept more: every address one segment below the applications
 * (`board` and `new` included), from any screen of them. `dossierPanelScope`
 * (`next.config.ts`) keeps it to a dossier, from the list and the board.
 */
export default function ApplicationsLayout({
  children,
  panel,
}: LayoutProps<"/admin/applications">) {
  return (
    <>
      {children}
      {panel}
    </>
  );
}
