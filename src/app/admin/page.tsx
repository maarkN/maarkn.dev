import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { overviewScope } from "@/components/admin/dashboard/dashboard-data";
import { NextSteps } from "@/components/admin/dashboard/next-steps";
import { OverviewFiltersBar } from "@/components/admin/dashboard/overview-filters";
import {
  AssistantSection,
  FiguresSection,
  ReachSection,
  Section,
  SectionLoading,
  TodaySection,
  WeeklySection,
  type SectionProps,
} from "@/components/admin/dashboard/overview-sections";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { parseOverviewFilters } from "@/lib/admin/overview";
import { getAdminFormat, getAdminLabels, getAdminSettings } from "@/lib/admin/request";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Session guard + searchParams: this route is never prerendered. */
export const dynamic = "force-dynamic";

/**
 * The overview (docs/design/backoffice.md): what waits for Marco, what comes
 * this week and whether the applications are getting answers. The period and
 * the route live in the address and cut everything below them (what they cut
 * is in `@/lib/admin/overview`).
 *
 * Each section reads on its own, inside its own `<Suspense>`: its title is in
 * sight from the start, a slow read holds only that section, and a failed one
 * says so there, never with a zero.
 */
export default async function AdminOverviewPage({ searchParams }: PageProps<"/admin">) {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A1

  const filters = parseOverviewFilters(await searchParams);
  const [labels, format, { timeZone }] = await Promise.all([getAdminLabels(), getAdminFormat(), getAdminSettings()]);
  const scope = overviewScope(filters, timeZone);
  const words = labels.overview;
  const props: SectionProps = { scope, filters, labels, format };
  const loading = <SectionLoading labels={labels} />;
  // A new cut is a new read: the sections show the bar again instead of the old numbers.
  const key = `${filters.weeks}|${filters.route}`;

  return (
    <AdminShell email={session.user.email ?? "admin"} translated>
      <div className="space-y-8 font-text">
        <PageHeader title={words.title} description={words.description} />
        <OverviewFiltersBar filters={filters} words={words.filters} />

        <div className="grid items-start gap-x-10 gap-y-12 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="@container min-w-0 space-y-12">
            <Suspense key={`figures|${key}`} fallback={loading}>
              <FiguresSection {...props} />
            </Suspense>

            <Section id="overview-weekly" title={words.weekly.title}>
              <Suspense key={`weekly|${key}`} fallback={loading}>
                <WeeklySection {...props} titleId="overview-weekly" />
              </Suspense>
            </Section>

            {/* Side by side only where each half has room for the names of the stages. */}
            <div className="grid gap-x-10 gap-y-12 @3xl:grid-cols-2">
              <Section id="overview-reach" title={words.reach.title}>
                <p className="max-w-[60ch] text-sm text-muted-foreground">{words.reach.help}</p>
                <Suspense key={`reach|${key}`} fallback={loading}>
                  <ReachSection {...props} titleId="overview-reach" />
                </Suspense>
              </Section>
              <Section
                id="overview-assistant"
                title={words.assistant.title}
                action={
                  <Button asChild variant="link">
                    <Link href="/admin/chat">{words.assistant.open}</Link>
                  </Button>
                }
              >
                <Suspense key={`assistant|${key}`} fallback={loading}>
                  <AssistantSection {...props} titleId="overview-assistant" />
                </Suspense>
              </Section>
            </div>

            <Section id="overview-today" title={words.today.title}>
              <Suspense key={`today|${key}`} fallback={loading}>
                <TodaySection {...props} />
              </Suspense>
            </Section>
          </div>

          <div id="proximos-passos" className="min-w-0 scroll-mt-4 bg-card p-5 text-card-foreground">
            <Section id="overview-next" title={words.next.title}>
              <NextSteps {...props} />
            </Section>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
