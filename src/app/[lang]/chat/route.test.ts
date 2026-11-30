import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { GET } = await import("./route");

const visit = (lang: string) =>
  GET(new Request(`https://maarkn.dev/${lang}/chat`), { params: Promise.resolve({ lang }) } as never).then(
    () => null,
    (error: { digest?: string }) => error.digest ?? null,
  );

describe("the old chat page", () => {
  it("opens the home in the same language with the assistant, temporarily", async () => {
    expect(await visit("en")).toBe("NEXT_REDIRECT;replace;/en?ask;307;");
    expect(await visit("pt-BR")).toBe("NEXT_REDIRECT;replace;/pt-BR?ask;307;");
  });

  it("does not exist in a language the site does not have", async () => {
    expect(await visit("fr")).toBe("NEXT_HTTP_ERROR_FALLBACK;404");
  });
});
