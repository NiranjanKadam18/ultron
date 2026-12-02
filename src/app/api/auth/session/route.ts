import { NextResponse } from "next/server";
import {
  CALENDAR_WRITE_SCOPE,
  GOOGLE_COOKIE_NAME,
  YOUTUBE_WRITE_SCOPE,
  getValidGoogleSession,
  hasScope,
} from "@/lib/google-auth";

export async function GET() {
  const session = await getValidGoogleSession();
  if (!session) {
    return NextResponse.json({
      authenticated: false,
      scopes: [],
      hasCalendarWrite: false,
      hasYouTubeWrite: false,
    });
  }

  return NextResponse.json({
    authenticated: true,
    user: session.user,
    scopes: session.scope ? session.scope.split(/\s+/) : [],
    hasCalendarWrite: hasScope(session, CALENDAR_WRITE_SCOPE),
    hasYouTubeWrite: hasScope(session, YOUTUBE_WRITE_SCOPE),
  });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(GOOGLE_COOKIE_NAME);
  return res;
}
