import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale, defaultLocale } from "@/i18n/config";
import { HomeScroll } from "@/components/site/home-scroll";
import { About } from "@/components/site/home/about";
import { Cases } from "@/components/site/home/cases";
import { Contact } from "@/components/site/home/contact";
import { Experience } from "@/components/site/home/experience";
import { HomeTracker } from "@/components/site/home/home-tracker";
import { Opening } from "@/components/site/home/opening";
import { PersonalProjects } from "@/components/site/home/personal-projects";
import { Process } from "@/components/site/home/process";
import { Solve } from "@/components/site/home/solve";
import { Stage } from "@/components/site/stage/stage";
import { Tech } from "@/components/site/home/tech";
import styles from "@/components/site/home/home.module.css";
import { getAllProjects, getSuccessCases } from "@/lib/projects-repo";
import { routeAlternates } from "@/lib/seo";
import { site } from "@/lib/site";
import { timeline } from "@/lib/timeline";

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  return { alternates: routeAlternates(hasLocale(lang) ? lang : defaultLocale) };
}

// Built once and kept for an hour, like the CLI version: the cases and the
// projects come from the database, and saving one in the backoffice
// revalidates this path (`revalidateProjectPages` in `@/lib/project-revalidation`).
export const revalidate = 3600;

/**
 * The home: the opening and the eight sections, all of it rendered here and
 * readable without JavaScript. What answers on the client is small and
 * local: the destinations, the experience window, the process, the
 * technologies, the form, and the tracker that tells the rail where the
 * visitor is. The stage behind it all (the projection) arrives once the page
 * is idle, and only decorates.
 */
export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const [dict, projects, cases] = await Promise.all([getDictionary(lang), getAllProjects(lang), getSuccessCases(lang)]);

  return (
    <main id="content" tabIndex={-1} className={`site-root ${styles.home}`}>
      <Stage />
      <HomeScroll />
      <HomeTracker />
      <Opening locale={lang} dict={dict} available={site.available} />
      <About locale={lang} dict={dict} />
      <Experience locale={lang} dict={dict} entries={timeline} />
      <Cases locale={lang} dict={dict} cases={cases} />
      <Solve locale={lang} dict={dict} projects={projects} />
      <Process locale={lang} dict={dict} />
      <Tech locale={lang} dict={dict} projects={projects} entries={timeline} />
      <PersonalProjects locale={lang} dict={dict} projects={projects} />
      <Contact locale={lang} dict={dict} />
    </main>
  );
}
