import { NextRequest, NextResponse } from "next/server";
import {
  CALENDAR_WRITE_SCOPE,
  getValidGoogleSession,
  hasScope,
} from "@/lib/google-auth";
import { CalendarEventItem } from "@/types/ultron";

export async function GET() {
  const session = await getValidGoogleSession();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated with Google." }, { status: 401 });
  }

  try {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(
        startOfDay.toISOString()
      )}&timeMax=${encodeURIComponent(
        endOfDay.toISOString()
      )}&singleEvents=true&orderBy=startTime`,
      {
        headers: { Authorization: `Bearer ${session.access_token}` },
      }
    );

    if (!res.ok) {
      const err = await res.text();
      return NextResponse.json({ error: `Calendar API error: ${err}` }, { status: res.status });
    }

    const data = await res.json();
    const events: CalendarEventItem[] = (data.items || []).map(
      (ev: {
        id: string;
        summary?: string;
        start?: { dateTime?: string; date?: string };
        end?: { dateTime?: string; date?: string };
        htmlLink?: string;
        location?: string;
        hangoutLink?: string;
      }) => ({
        id: ev.id,
        summary: ev.summary || "Untitled Event",
        start: ev.start?.dateTime || ev.start?.date || "",
        end: ev.end?.dateTime || ev.end?.date || "",
        htmlLink: ev.htmlLink,
        location: ev.location,
        meetLink: ev.hangoutLink,
      })
    );

    return NextResponse.json({
      events,
      hasWriteAccess: hasScope(session, CALENDAR_WRITE_SCOPE),
    });
  } catch (error) {
    console.error("Calendar GET error:", error);
    return NextResponse.json({ error: "Failed to fetch calendar events." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getValidGoogleSession();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated with Google." }, { status: 401 });
  }

  if (!hasScope(session, CALENDAR_WRITE_SCOPE)) {
    return NextResponse.json(
      {
        needsUpgrade: true,
        upgradeUrl: "/api/auth/google?upgrade=calendar",
        error: "Calendar write permission is required to create events.",
      },
      { status: 403 }
    );
  }

  try {
    const { summary, startIso, endIso, description, timezone = "Asia/Kolkata" } =
      await req.json();

    if (!summary || !startIso) {
      return NextResponse.json({ error: "summary and startIso are required." }, { status: 400 });
    }

    const computedEnd =
      endIso || new Date(new Date(startIso).getTime() + 60 * 60 * 1000).toISOString();

    const res = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          summary,
          description: description || "Created by ULTRON",
          start: { dateTime: startIso, timeZone: timezone },
          end: { dateTime: computedEnd, timeZone: timezone },
        }),
      }
    );

    if (!res.ok) {
      const err = await res.text();
      return NextResponse.json({ error: `Calendar create error: ${err}` }, { status: res.status });
    }

    const created = await res.json();
    return NextResponse.json({ ok: true, event: created });
  } catch (error) {
    console.error("Calendar POST error:", error);
    return NextResponse.json({ error: "Failed to create calendar event." }, { status: 500 });
  }
}
