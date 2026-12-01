/**
 * The applications and their dossier. `panel` is the dossier opened from the
 * list or the board: the route `@panel/(.)[id]` intercepts the address of the
 * dossier on a navigation from here, and shows its summary beside the screen
 * that opened it. Loaded from outside, or reloaded, the address is the page.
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
