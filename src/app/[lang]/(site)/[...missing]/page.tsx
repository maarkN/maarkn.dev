import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { lostMetadata } from "@/components/n1/pages/lost";
import { hasLocale } from "@/i18n/config";

/**
 * Any address under a language that no page answers (`/pt-BR/nope`,
 * `/en/projects/x/y`): the site's 404 (`not-found.tsx`, beside it), inside the chrome,
 * in the language of the address, and not the bare page Next.js draws when no
 * route matches. A catch-all only matches when nothing else does, so every
 * other route, the CLI version included, is untouched.
 */
export async function generateMetadata({ params }: PageProps<"/[lang]/[...missing]">): Promise<Metadata> {
  const { lang } = await params;
  return hasLocale(lang) ? lostMetadata(lang) : {};
}

export default function Missing(): never {
  notFound();
}
