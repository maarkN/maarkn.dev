import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { AdminDictionary } from "@/i18n/config";
import { SPONSORSHIP_ROUTE_KEYS } from "@/lib/applications";
import { OVERVIEW_WEEKS, overviewHref, type OverviewFilters } from "@/lib/admin/overview";
import { fill } from "@/lib/admin/text";

/**
 * The period and the route of the overview, in one row above everything they
 * cut: links, because the address holds them (A12), each group with its name
 * in sight and the one in force marked for the eye and for a screen reader
 * (`aria-current`). Server-safe.
 */
export function OverviewFiltersBar({
  filters,
  words,
}: {
  filters: OverviewFilters;
  words: AdminDictionary["overview"]["filters"];
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <div role="group" aria-labelledby="overview-period" className="flex flex-wrap items-center gap-2">
          <span id="overview-period" className="pr-1 text-sm text-muted-foreground">
            {words.period}
          </span>
          {OVERVIEW_WEEKS.map((weeks) => (
            <Button key={weeks} asChild variant="ghost">
              <Link
                href={overviewHref({ ...filters, weeks })}
                aria-current={filters.weeks === weeks ? "true" : undefined}
                scroll={false}
              >
                {fill(words.weeks, { count: weeks })}
              </Link>
            </Button>
          ))}
        </div>
        <div role="group" aria-labelledby="overview-route" className="flex flex-wrap items-center gap-2">
          <span id="overview-route" className="pr-1 text-sm text-muted-foreground">
            {words.route}
          </span>
          {(["", ...SPONSORSHIP_ROUTE_KEYS] as const).map((route) => (
            <Button key={route || "all"} asChild variant="ghost">
              <Link
                href={overviewHref({ ...filters, route })}
                aria-current={filters.route === route ? "true" : undefined}
                scroll={false}
              >
                {route ? words.routes[route] : words.allRoutes}
              </Link>
            </Button>
          ))}
        </div>
      </div>
      <p className="max-w-[72ch] text-sm text-muted-foreground">{words.note}</p>
    </div>
  );
}
