import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";

/**
 * The old chat page: the home, with the Rádio open (`?ask`, read and taken
 * out of the address by components/n1/chrome/radio-trigger.tsx, so a reload
 * does not open it again). Temporary, like the other
 * redirects of the rebranding, so going back to an earlier version leaves
 * nothing cached in the browser.
 */
export async function GET(_req: Request, ctx: RouteContext<"/[lang]/chat">) {
  const { lang } = await ctx.params;
  if (!hasLocale(lang)) notFound();
  redirect(`/${lang}?ask`);
}
