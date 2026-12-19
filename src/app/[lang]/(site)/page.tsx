import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { About } from "@/components/n1/sections/career/about";
import { Career } from "@/components/n1/sections/career/career";
import { Contact } from "@/components/n1/sections/career/contact";
import { Method } from "@/components/n1/sections/flight/method";
import { Stack } from "@/components/n1/sections/flight/stack";
import { Projects } from "@/components/n1/sections/garage/projects";
import styles from "@/components/n1/sections/home.module.css";
import { Race } from "@/components/n1/sections/race/race";
import { Talk } from "@/components/n1/sections/talk/talk";
import { HomeScroll } from "@/components/site/home-scroll";
import { getDictionary, hasLocale, defaultLocale } from "@/i18n/config";
import { routeAlternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  return { alternates: routeAlternates(hasLocale(lang) ? lang : defaultLocale) };
}

// Built once and kept for an hour, like the CLI version: the projects come
// from the database, and saving one in the backoffice revalidates this path
// (`revalidateProjectPages` in `@/lib/project-revalidation`).
export const revalidate = 3600;

/**
 * The home of N1, in the order of the prototype (T12): the race (start,
 * engineering, performance), the projects on paper, Talk+, how I work, the
 * stack, the career on paper, about me and the contact. Every section renders
 * here, readable without JavaScript; each group fills its own
 * (src/components/n1/sections/<area>/).
 */
export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = (await getDictionary(lang)).site.n1;

  return (
    <main id="content" tabIndex={-1} className={`n1-root ${styles.home}`} data-home="">
      <HomeScroll />
      <Race t={t} locale={lang} />
      <Projects t={t} lang={lang} />
      <Talk t={t} lang={lang} />
      <Method t={t} />
      <Stack t={t} />
      <Career t={t} locale={lang} />
      <About t={t} />
      <Contact t={t} />
    </main>
  );
}
