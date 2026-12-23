import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/** When Marco marks himself unavailable (`site.available`), the summary and the links say so. */

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ dbConfigured: false, db: {} }));
vi.mock("@/lib/site", async (original) => {
  const { site } = await original<typeof import("@/lib/site")>();
  return { site: { ...site, available: false } };
});
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
  usePathname: () => "/en/summary",
  useParams: () => ({ lang: "en" }),
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const { default: SummaryPage } = await import("./summary/page");
const { default: LinksPage } = await import("./links/page");
const en = (await import("@/dictionaries/en.json")).default;
const ptBR = (await import("@/dictionaries/pt-BR.json")).default;

const html = async (page: (props: never) => Promise<React.ReactElement>, lang: string) =>
  renderToStaticMarkup(await page({ params: Promise.resolve({ lang }) } as never));

describe("unavailable", () => {
  it("the summary says so in place of what he is looking for", async () => {
    const page = await html(SummaryPage as never, "pt-BR");
    expect(page).toContain(ptBR.site.n1.pages.summary.values.unavailable);
    expect(page).not.toContain(ptBR.site.n1.pages.summary.values.seeking);
  });

  it("the links leave out the sentence of availability", async () => {
    const page = await html(LinksPage as never, "en");
    expect(page).not.toContain(en.site.n1.pages.links.available);
    expect(page).toContain(en.site.n1.pages.links.channels.email);
  });
});
