"use server";

/**
 * Connection to Google Calendar, from the settings screen (ADR 0004).
 *
 * `startGoogleCalendarConnection` seals the `state` and the PKCE verifier in a
 * cookie and returns Google's address; the client navigates there itself, so
 * the redirect is a navigation and never meets `form-action 'self'`. The
 * return is `src/app/api/admin/google-calendar/callback/route.ts`.
 *
 * The settings screen is translated: each message is written with the admin's
 * labels (A4). What Google or the connection says (`listed.message`) arrives
 * from the library as it is, in Portuguese, the language the agent reads too.
 */

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminLabels } from "@/lib/admin/request";
import { counted } from "@/lib/admin/text";
import { auth } from "@/lib/auth";
import { dbConfigured } from "@/lib/db";
import { safeDbError } from "@/lib/safe-error";
import {
  GOOGLE_CALLBACK_PATH,
  readGoogleCalendarConfig,
  redirectUriFor,
} from "@/lib/google-calendar/config";
import { settingsCalendars } from "@/lib/google-calendar/agenda";
import {
  authorizationUrl,
  newCodeVerifier,
  newState,
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_SECONDS,
  sealState,
} from "@/lib/google-calendar/oauth";
import { disconnect, readConnection, saveSelectedCalendars } from "@/lib/google-calendar/session";
import type { ActionResult } from "./action-result";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A2, outside any try/catch
  return session;
}

/** The words of the Google Calendar part of the settings, in the language of the screen. */
async function googleWords() {
  return (await getAdminLabels()).settings.google;
}

/** The origin the browser used, behind the proxy. */
function requestOrigin(h: Headers): string {
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:5050";
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() || (local ? "http" : "https");
  return `${proto}://${host}`;
}

export async function startGoogleCalendarConnection(): Promise<ActionResult<{ url: string }>> {
  const session = await requireAdmin();
  const words = await googleWords();
  const config = readGoogleCalendarConfig();
  if (config.status !== "ready") return { ok: false, message: words.config[config.status] };
  if (!dbConfigured) return { ok: false, message: words.connectNoDatabase };
  const email = session.user?.email;
  if (!email) return { ok: false, message: words.noEmail };

  const redirectUri = redirectUriFor(config, requestOrigin(await headers()));
  const state = newState();
  const verifier = newCodeVerifier();
  (await cookies()).set(
    OAUTH_STATE_COOKIE,
    sealState({ state, verifier, redirectUri, user: email, expiresAt: Date.now() + OAUTH_STATE_TTL_SECONDS * 1000 }, config.key),
    {
      httpOnly: true,
      // Lax: Google brings the browser back with a top-level GET, which Lax allows.
      sameSite: "lax",
      secure: redirectUri.startsWith("https:"),
      path: GOOGLE_CALLBACK_PATH,
      maxAge: OAUTH_STATE_TTL_SECONDS,
    },
  );
  const current = await readConnection();
  const loginHint = current.status === "reconnect" ? current.accountEmail : null;
  return { ok: true, data: { url: authorizationUrl({ clientId: config.clientId, redirectUri, state, verifier, loginHint }) } };
}

export async function disconnectGoogleCalendar(): Promise<ActionResult> {
  await requireAdmin();
  const { settings, common } = await getAdminLabels();
  const words = settings.google;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };
  try {
    const { revoked } = await disconnect();
    revalidatePath("/admin/settings");
    return { ok: true, message: revoked ? words.disconnected : words.disconnectedUnconfirmed };
  } catch (err) {
    console.error("[admin] disconnect google calendar failed", safeDbError(err));
    return { ok: false, message: words.disconnectFailed };
  }
}

/** Which calendars the week shows. Only ids the account lists are accepted. */
export async function saveGoogleCalendarSelection(formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const { settings, common } = await getAdminLabels();
  const words = settings.google;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };
  const wanted = new Set(formData.getAll("calendarId").map(String).filter((id) => id.length > 0 && id.length <= 300));
  const listed = await settingsCalendars();
  if (!listed.ok) return { ok: false, message: listed.message };
  const ids = listed.calendars
    .filter((entry) => !entry.isInterviews && wanted.has(entry.id))
    .map((entry) => entry.id);
  try {
    await saveSelectedCalendars(ids);
    revalidatePath("/admin/settings");
    return { ok: true, message: counted(words.saved, ids.length) };
  } catch (err) {
    console.error("[admin] save calendar selection failed", safeDbError(err));
    return { ok: false, message: words.saveFailed };
  }
}

/**
 * Looks again for the "Entrevistas" the app created and, when it is not in the
 * account any more, creates another. The one place of the settings that may
 * create it: a click, never the render of the page.
 */
export async function findInterviewsCalendarAgain(): Promise<ActionResult> {
  await requireAdmin();
  const words = await googleWords();
  const listed = await settingsCalendars({ create: true });
  revalidatePath("/admin/settings");
  if (!listed.ok) return { ok: false, message: listed.message };
  if (!listed.interviewsCalendarId) {
    return { ok: false, message: listed.interviewsMessage ?? words.notFound };
  }
  return { ok: true, message: listed.interviewsStatus === "created" ? words.created : words.found };
}
