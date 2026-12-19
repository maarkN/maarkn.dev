import type { Metadata } from "next";
import { getDictionary, type Locale } from "@/i18n/config";

/**
 * The tab of an address that is no project, experience or note: what the 404
 * is, in the language of the address, and not the home's title, which the
 * page would inherit from the layout. Its `generateMetadata` answers with it
 * when it finds nothing; Next.js adds `noindex` to every 404 on its own.
 */
export async function lostMetadata(lang: Locale): Promise<Metadata> {
  return { title: (await getDictionary(lang)).site.n1.notFound.meta };
}
