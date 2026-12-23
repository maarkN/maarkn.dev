import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import pt from "@/dictionaries/pt-BR.json";
import { MARK } from "./brand";
import { readN1Dark } from "./n1/tokens";
import { OG_N1, OG_SIZE, siteOgImage, terminalOgImage } from "./og";
import { OG_IMAGE_ID, siteCard } from "./og-route";

vi.mock("server-only", () => ({}));

/** Width and height of a PNG, from its IHDR chunk. */
async function pngSize(response: Response) {
  const bytes = Buffer.from(await response.arrayBuffer());
  expect(bytes.subarray(1, 4).toString()).toBe("PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** Every `opengraph-image.tsx` under a folder. */
function cards(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cards(path);
    return name === "opengraph-image.tsx" ? [path] : [];
  });
}

describe("the site's card", () => {
  it("is drawn in the colours of N1 and the mark's orange", () => {
    const n1 = readN1Dark();
    expect(OG_N1).toEqual({
      page: n1["--deep-2"],
      text: n1["--white"],
      text2: n1["--text-2"],
      text3: n1["--text-3"],
      orange: n1["--orange"],
      ice: n1["--ice"],
      line: n1["--line"],
      brand: MARK.color,
    });
    // The faces of N1, not those of the old site.
    const source = readFileSync("src/lib/og.tsx", "utf8");
    expect(source).toMatch(/Anton-Regular\.og\.ttf/);
    expect(source).toMatch(/SpaceGrotesk-Text\.og\.ttf/);
    expect(source).not.toMatch(/HubotSans|MonaSans/);
  });

  it("renders at the size the networks ask for, with every part, a long title and accents", async () => {
    const image = await siteOgImage({
      locale: "pt-BR",
      path: "/projects/x",
      label: "Projetos",
      status: "aberto a vagas sênior, remoto ou com mudança",
      title: "Uma plataforma de atendimento com IA que responde por texto e por voz, em português e em inglês",
      subtitle: "Ação, coração, ênfase: ãõç áéíóú — ".repeat(10),
      lines: ["2025 · Produto", "Go · TypeScript · PostgreSQL"],
      byline: "Marco Filho · Engenheiro Fullstack Sênior · Tech Lead",
    });
    expect(await pngSize(image)).toEqual(OG_SIZE);
  }, 20000);

  it("renders a short title at the largest size", async () => {
    const image = await siteOgImage({ locale: "en", path: "", label: "Career", title: "Marco Filho", byline: "Marco Filho" });
    expect(await pngSize(image)).toEqual(OG_SIZE);
  }, 20000);

  it("renders with nothing but a title", async () => {
    const image = await siteOgImage({ locale: "en", path: "", label: "", title: "Notes", byline: "Marco Filho" });
    expect(await pngSize(image)).toEqual(OG_SIZE);
  }, 20000);

  it("leaves the terminal card to the CLI version", async () => {
    const image = await terminalOgImage({ locale: "en", path: "~", command: "whoami", title: "Marco Filho" });
    expect(await pngSize(image)).toEqual(OG_SIZE);
    const site = cards("src/app/[lang]").filter((file) => !file.includes("(terminal)"));
    expect(site.length).toBe(9);
    for (const file of site) {
      const source = readFileSync(file, "utf8");
      expect(source, file).toMatch(/siteCard\(/);
      expect(source, file).not.toMatch(/terminalOgImage/);
    }
    const cli = readFileSync("src/app/[lang]/(terminal)/terminal/opengraph-image.tsx", "utf8");
    expect(cli).toMatch(/terminalOgImage/);
  }, 20000);
});

describe("the card of a route", () => {
  const { generateImageMetadata } = siteCard(({ dict }) => ({
    path: "/projects",
    label: dict.site.pages.projects,
    title: dict.site.pages.projects,
  }));

  it("names, in the language of the address, what the card says", async () => {
    const [ptMeta] = await generateImageMetadata({ params: { lang: "pt-BR" } });
    const [enMeta] = await generateImageMetadata({ params: Promise.resolve({ lang: "en" }) });
    expect(ptMeta.id).toBe(OG_IMAGE_ID);
    expect(ptMeta.alt).toBe(pt.site.meta.imageAlt.replace("{title}", pt.site.pages.projects));
    expect(enMeta.alt).toBe(en.site.meta.imageAlt.replace("{title}", en.site.pages.projects));
    expect(ptMeta.size).toEqual(OG_SIZE);
  });

  it("falls back to English for a language that does not exist", async () => {
    const [meta] = await generateImageMetadata({ params: { lang: "fr" } });
    expect(meta.alt).toContain(en.site.pages.projects);
  });
});
