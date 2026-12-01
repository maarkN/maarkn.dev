import { describe, expect, it } from "vitest";
import en from "@/dictionaries/en.json";
import pt from "@/dictionaries/pt-BR.json";
import { pageMetadata, personLd, routeAlternates, websiteLd } from "./seo";

// Mirrors `locales` in i18n/config (server-only, so not importable here).
const locales = ["en", "pt-BR"] as const;

describe("routeAlternates", () => {
  it("declares canonical + hreflang for both locales and x-default on the home", () => {
    expect(routeAlternates("pt-BR")).toEqual({
      canonical: "/pt-BR",
      languages: { en: "/en", "pt-BR": "/pt-BR", "x-default": "/en" },
    });
  });

  it("keeps the locale-less path on every alternate of an inner route", () => {
    const alt = routeAlternates("en", "/projects/x");
    expect(alt.canonical).toBe("/en/projects/x");
    expect(alt.languages).toEqual({
      en: "/en/projects/x",
      "pt-BR": "/pt-BR/projects/x",
      "x-default": "/en/projects/x",
    });
  });

  it("covers every configured locale", () => {
    const languages = routeAlternates("en", "/blog").languages as Record<string, string>;
    for (const l of locales) expect(languages[l]).toBe(`/${l}/blog`);
  });
});

describe("pageMetadata", () => {
  it("gives a page its own title, description and address in the previews, not the home's", () => {
    const meta = pageMetadata("pt-BR", "/projects/x", { title: "X", description: "Um projeto." });
    expect(meta.title).toBe("X");
    expect(meta.alternates).toEqual(routeAlternates("pt-BR", "/projects/x"));
    expect(meta.openGraph).toMatchObject({
      title: "X",
      description: "Um projeto.",
      url: "/pt-BR/projects/x",
      locale: "pt_BR",
      alternateLocale: ["en_US"],
      siteName: "maarkn.dev",
    });
    expect(meta.twitter).toMatchObject({ card: "summary_large_image", title: "X", description: "Um projeto." });
  });

  it("keeps a page without a description valid", () => {
    const meta = pageMetadata("en", "/career", { title: "Career" });
    expect(meta.description).toBeUndefined();
    expect(meta.openGraph).toMatchObject({ url: "/en/career", locale: "en_US", alternateLocale: ["pt_BR"] });
  });
});

describe("JSON-LD", () => {
  it("takes the Person's job title and description from the dictionary of the route", () => {
    const enLd = personLd("en", en.site.meta);
    const ptLd = personLd("pt-BR", pt.site.meta);
    expect(enLd["@type"]).toBe("Person");
    expect(enLd.jobTitle).toBe(en.site.meta.jobTitle);
    expect(ptLd.jobTitle).toBe(pt.site.meta.jobTitle);
    expect(ptLd.description).toBe(pt.site.meta.description);
    expect(enLd.jobTitle).not.toBe(ptLd.jobTitle);
    expect(websiteLd()["@type"]).toBe("WebSite");
  });

  it("is what schema.org asks of a Person and a WebSite: absolute addresses, no empty field", () => {
    for (const ld of [personLd("pt-BR", pt.site.meta), websiteLd()]) {
      expect(ld["@context"]).toBe("https://schema.org");
      const walk = (value: unknown): void => {
        if (typeof value === "string") {
          expect(value.trim()).not.toBe("");
          if (/^(https?:|\/)/.test(value)) expect(value).toMatch(/^https:\/\/|^mailto:/);
        } else if (Array.isArray(value)) value.forEach(walk);
        else if (value && typeof value === "object") Object.values(value).forEach(walk);
        else expect(value).not.toBeUndefined();
      };
      walk(ld);
    }
    expect(personLd("en", en.site.meta).url).toBe("https://maarkn.dev/en");
  });

  it("points the Person's image at the card of the route's home", () => {
    expect(personLd("pt-BR", pt.site.meta).image).toBe("https://maarkn.dev/pt-BR/opengraph-image/card");
  });
});
