import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { GOOGLE_CALLBACK_PATH } from "@/lib/google-calendar/config";
import { completeConnection } from "@/lib/google-calendar/connect";
import { OAUTH_STATE_COOKIE } from "@/lib/google-calendar/oauth";

/**
 * Where Google sends the browser back after the consent screen. Requires the
 * backoffice session, like every page under `/admin` (there is no middleware):
 * without it, nothing is exchanged and the browser goes to the login.
 *
 * The state cookie is single-use: every answer deletes it. Redirects are
 * relative (`Location: /admin/...`), so behind the proxy they stay on the
 * origin the browser used.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function redirectTo(path: string): NextResponse {
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: path, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
  response.cookies.set(OAUTH_STATE_COOKIE, "", { path: GOOGLE_CALLBACK_PATH, maxAge: 0, httpOnly: true, sameSite: "lax" });
  return response;
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user) return redirectTo("/admin/login");
  let outcome;
  try {
    outcome = await completeConnection({
      sessionUser: session.user.email ?? null,
      cookie: request.cookies.get(OAUTH_STATE_COOKIE)?.value,
      params: request.nextUrl.searchParams,
    });
  } catch (err) {
    // The detail stays out of the log: it can carry the code from the address.
    console.error("[google-calendar] callback failed", err instanceof Error ? err.name : "erro");
    outcome = "error" as const;
  }
  if (outcome === "login") return redirectTo("/admin/login");
  return redirectTo(`/admin/settings?google=${outcome}`);
}
