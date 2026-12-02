import { NextRequest, NextResponse } from "next/server";
import { Type } from "@google/genai";
import { GEMINI_MODEL, ULTRON_SYSTEM_PROMPT, getGeminiClient } from "@/lib/gemini";
import {
  CALENDAR_WRITE_SCOPE,
  getValidGoogleSession,
  hasScope,
} from "@/lib/google-auth";
import { MemoryItem } from "@/types/ultron";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const message = String(body.message || "").trim();
    const history: { role: "user" | "ultron"; content: string }[] = Array.isArray(body.history)
      ? body.history.slice(-10)
      : [];
    const memories: MemoryItem[] = Array.isArray(body.memories) ? body.memories : [];
    const timezone: string = body.timezone || "Asia/Kolkata";
    const speechLang: string = body.speechLang || "en-IN";

    if (!message) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const now = new Date();
    const localNow = now.toLocaleString("en-IN", {
      timeZone: timezone,
      dateStyle: "full",
      timeStyle: "short",
    });

    const memoryContext =
      memories.length > 0
        ? memories.map((m) => `- [${m.category}] ${m.content}`).join("\n")
        : "No saved memories yet.";

    const historyText =
      history.length > 0
        ? history
            .map((h) => `${h.role === "user" ? "Boss" : "ULTRON"}: ${h.content}`)
            .join("\n")
        : "None";

    const prompt = `${ULTRON_SYSTEM_PROMPT}

Current local date/time (${timezone}): ${localNow} (ISO UTC: ${now.toISOString()})

Known memories about Boss:
${memoryContext}

Recent conversation:
${historyText}

Boss's active voice input language: ${speechLang}
Boss just said: "${message}"

Instructions:
1. Reply as ULTRON to Boss.
2. Extract any NEW personal facts about Boss from their message into "newMemories" (categories: name, goal, preference, person, task, meeting, fact). Only extract genuine new info worth remembering; otherwise return [].
3. Detect if Boss is asking to schedule a calendar event (e.g. "meeting kal 4 baje set karo", "schedule a call tomorrow at 3pm"). If so, set intentType to "create_calendar_event" and fill eventSummary, eventStartIso (valid ISO-8601 with timezone offset, e.g. +05:30 for IST), and eventEndIso (default 1 hour after start if duration not specified).
4. If Boss asks about today's schedule/meetings, set intentType to "read_calendar".
5. If Boss asks about their YouTube channel/videos/comments, set intentType to "read_youtube".
6. Otherwise set intentType to "none".`;

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            newMemories: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  category: {
                    type: Type.STRING,
                    enum: ["name", "goal", "preference", "person", "task", "meeting", "fact"],
                  },
                  content: { type: Type.STRING },
                },
                required: ["category", "content"],
              },
            },
            intentType: {
              type: Type.STRING,
              enum: ["none", "create_calendar_event", "read_calendar", "read_youtube"],
            },
            eventSummary: { type: Type.STRING },
            eventStartIso: { type: Type.STRING },
            eventEndIso: { type: Type.STRING },
            eventDescription: { type: Type.STRING },
          },
          required: ["reply", "newMemories", "intentType"],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    let reply: string = parsed.reply || "Systems online, Boss. Say that again?";
    const newMemories = Array.isArray(parsed.newMemories) ? parsed.newMemories : [];
    const intentType: string = parsed.intentType || "none";

    let calendarResult:
      | {
          status: "created" | "needs_upgrade" | "needs_auth" | "error";
          summary?: string;
          link?: string;
          upgradeUrl?: string;
          message?: string;
        }
      | undefined;

    if (intentType === "create_calendar_event" && parsed.eventSummary && parsed.eventStartIso) {
      const session = await getValidGoogleSession();
      if (!session) {
        calendarResult = {
          status: "needs_auth",
          message: "Sign in with Google first to add events to your calendar.",
        };
        reply += " Connect your Google account first, Boss, and I will lock that into your calendar.";
      } else if (!hasScope(session, CALENDAR_WRITE_SCOPE)) {
        calendarResult = {
          status: "needs_upgrade",
          summary: parsed.eventSummary,
          upgradeUrl: "/api/auth/google?upgrade=calendar",
          message: "Calendar write permission needed.",
        };
        reply += " Grant me Calendar write access below, Boss, and I'll lock it in.";
      } else {
        const endIso =
          parsed.eventEndIso ||
          new Date(new Date(parsed.eventStartIso).getTime() + 60 * 60 * 1000).toISOString();
        const calRes = await fetch(
          "https://www.googleapis.com/calendar/v3/calendars/primary/events",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${session.access_token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              summary: parsed.eventSummary,
              description: parsed.eventDescription || "Scheduled by ULTRON",
              start: { dateTime: parsed.eventStartIso, timeZone: timezone },
              end: { dateTime: endIso, timeZone: timezone },
            }),
          }
        );

        if (calRes.ok) {
          const created = await calRes.json();
          calendarResult = {
            status: "created",
            summary: created.summary || parsed.eventSummary,
            link: created.htmlLink,
          };
        } else {
          const errText = await calRes.text();
          calendarResult = {
            status: "error",
            message: errText.slice(0, 200),
          };
        }
      }
    } else if (intentType === "read_calendar") {
      const session = await getValidGoogleSession();
      if (session) {
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date();
        endOfDay.setHours(23, 59, 59, 999);
        const calRes = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(
            startOfDay.toISOString()
          )}&timeMax=${encodeURIComponent(
            endOfDay.toISOString()
          )}&singleEvents=true&orderBy=startTime`,
          {
            headers: { Authorization: `Bearer ${session.access_token}` },
          }
        );
        if (calRes.ok) {
          const data = await calRes.json();
          const items = data.items || [];
          if (items.length === 0) {
            reply = "Your calendar is completely clear today, Boss. Zero meetings on the radar.";
          } else {
            const list = items
              .slice(0, 5)
              .map((ev: { summary?: string; start?: { dateTime?: string; date?: string } }) => {
                const t = ev.start?.dateTime
                  ? new Date(ev.start.dateTime).toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: timezone,
                    })
                  : "All day";
                return `${ev.summary || "Untitled"} at ${t}`;
              })
              .join(", ");
            reply = `You have ${items.length} event${items.length > 1 ? "s" : ""} today, Boss: ${list}.`;
          }
        }
      } else {
        reply += " Connect Google in the Google tab so I can read your live calendar, Boss.";
      }
    }

    return NextResponse.json({
      reply,
      newMemories,
      intentType,
      calendarResult,
    });
  } catch (error) {
    console.error("Chat API error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to process chat." },
      { status: 500 }
    );
  }
}
