import { randomBytes } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { createFormat } from "@/lib/format";
import { createFakeDb, type FakeDb } from "@/lib/mcp/test/fake-db";

/**
 * The card of the connection in each state. Without the variables the
 * integration is off and says what is missing; without the key the connection
 * is unavailable, with the reason, and there is no button to connect.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { email: "admin@example.com" } }) }));
const held = vi.hoisted(() => ({ db: {} as Record<string, unknown> }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: (_target, model) => held.db[model as string] }),
}));

const { GoogleCalendarCard } = await import("./google-calendar-card");

let db: FakeDb;

beforeEach(() => {
  db = createFakeDb();
  held.db = db as unknown as Record<string, unknown>;
});

afterEach(() => vi.unstubAllEnvs());

const pt = { words: ptBR.admin.settings.google, format: createFormat({ locale: "pt-BR", timeZone: "America/Sao_Paulo" }) };
const english = { words: en.admin.settings.google, format: createFormat({ locale: "en", timeZone: "America/Sao_Paulo" }) };

const text = async (outcome?: string, { words, format } = pt) =>
  renderToStaticMarkup(await GoogleCalendarCard({ outcome, words, format }))
    .replace(/<!-- -->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

function configure(withKey = true) {
  vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "test-client");
  vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "test-secret");
  vi.stubEnv("GOOGLE_CALENDAR_TOKEN_KEY", withKey ? randomBytes(32).toString("base64") : "");
}

describe("the Google Calendar card", () => {
  it("without the variables, says the integration is off and offers nothing", async () => {
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "");
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "");
    const card = await text();
    expect(card).toContain("Integração desligada");
    expect(card).not.toContain("Conectar conta Google");
    expect(db.rows.googleCalendarConnection()).toHaveLength(0);
  });

  it("without the key, explains it instead of offering to connect", async () => {
    configure(false);
    const card = await text();
    expect(card).toContain("falta a chave de cifra GOOGLE_CALENDAR_TOKEN_KEY");
    expect(card).toContain("nem em claro");
    expect(card).not.toContain("Conectar conta Google");
  });

  it("configured and never connected, offers to connect and says what is asked", async () => {
    configure();
    const card = await text();
    expect(card).toContain("Nenhuma conta conectada");
    // One line per scope asked, and nothing that writes outside what the app creates.
    expect(card).toContain("ver a lista de calendários");
    expect(card).toContain("ler os compromissos, sem poder alterá-los");
    expect(card).toContain('criar o calendário "Entrevistas" e escrever só nos calendários que ele mesmo criou');
    expect(card).not.toContain("alterar compromissos");
    expect(card).toContain('Um calendário "Entrevistas" criado à mão não serve');
    expect(card).toContain("Conectar conta Google");
  });

  it("explains a refused consent on the way back", async () => {
    configure();
    expect(await text("denied")).toContain("Você recusou o acesso na tela do Google. Nada foi conectado");
    expect(await text("invalid_state")).toContain("não corresponde a uma conexão iniciada nesta sessão");
    // An unknown value shows nothing.
    const none = await text();
    expect(await text("<script>")).toBe(none);
    expect(await text("constructor")).toBe(none);
  });

  it("revoked at Google, asks to connect again", async () => {
    configure();
    await db.googleCalendarConnection.create({
      data: { id: "google", accountEmail: "marco@example.com", refreshTokenCipher: null, revokedAt: new Date(), appOrigin: "https://x" },
    });
    const card = await text();
    expect(card).toContain("conecte a conta de novo");
    expect(card).toContain("Reconectar conta Google");
    expect(card).toContain("As entrevistas continuam no backoffice");
  });

  it("speaks the language of the screen", async () => {
    configure();
    const card = await text("denied", english);
    expect(card).toContain("No account connected. Connecting asks Google to:");
    expect(card).toContain("Connect Google account");
    expect(card).toContain("You refused the access on Google's screen");
    expect(card).not.toContain("Nenhuma conta conectada");
  });
});
