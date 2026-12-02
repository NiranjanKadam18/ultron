import { NextRequest, NextResponse } from "next/server";
import { GEMINI_MODEL, ULTRON_SYSTEM_PROMPT, getGeminiClient } from "@/lib/gemini";
import { getValidGoogleSession } from "@/lib/google-auth";
import { MemoryItem } from "@/types/ultron";

const DISCLAIMER = "General info, not investment advice";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const watchlist: string[] = Array.isArray(body.watchlist) ? body.watchlist : [];
    const memories: MemoryItem[] = Array.isArray(body.memories) ? body.memories : [];
    const timezone: string = body.timezone || "Asia/Kolkata";

    const session = await getValidGoogleSession();

    let calendarSummary = "Google account not connected (Calendar unavailable).";
    let youtubeSummary = "Google account not connected (YouTube stats unavailable).";

    if (session) {
      const headers = { Authorization: `Bearer ${session.access_token}` };

      // 1. Fetch today's calendar
      try {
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
          { headers }
        );
        if (calRes.ok) {
          const calData = await calRes.json();
          const items = calData.items || [];
          if (items.length === 0) {
            calendarSummary = "No meetings scheduled today.";
          } else {
            calendarSummary = items
              .slice(0, 6)
              .map((ev: { summary?: string; start?: { dateTime?: string; date?: string } }) => {
                const t = ev.start?.dateTime
                  ? new Date(ev.start.dateTime).toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: timezone,
                    })
                  : "All day";
                return `${t}: ${ev.summary || "Untitled"}`;
              })
              .join("; ");
          }
        }
      } catch {
        calendarSummary = "Could not fetch Calendar events.";
      }

      // 2. Fetch YouTube stats
      try {
        const ytRes = await fetch(
          "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
          { headers }
        );
        if (ytRes.ok) {
          const ytData = await ytRes.json();
          const ch = ytData.items?.[0];
          if (ch) {
            youtubeSummary = `${ch.snippet?.title}: ${ch.statistics?.subscriberCount || 0} subscribers, ${
              ch.statistics?.viewCount || 0
            } total views, ${ch.statistics?.videoCount || 0} videos.`;
          } else {
            youtubeSummary = "No YouTube channel linked.";
          }
        }
      } catch {
        youtubeSummary = "Could not fetch YouTube stats.";
      }
    }

    const stocksText = watchlist.length > 0 ? watchlist.join(", ") : "NIFTY 50, S&P 500";
    const memoryContext =
      memories.length > 0
        ? memories
            .slice(0, 10)
            .map((m) => `- ${m.content}`)
            .join("\n")
        : "None";

    const todayStr = new Date().toLocaleDateString("en-IN", {
      timeZone: timezone,
      dateStyle: "full",
    });

    const prompt = `${ULTRON_SYSTEM_PROMPT}

Generate Boss's MORNING BRIEF before market opens for ${todayStr}.
Use Google Search to check the latest market news, pre-market cues, and recent price/news headlines for Boss's watchlist: ${stocksText}.

Include these three sections clearly and concisely (spoken-friendly, crisp, ~120-160 words total):
1. Calendar: ${calendarSummary}
2. YouTube Pulse: ${youtubeSummary}
3. Market & Watchlist Brief (${stocksText}): Latest news/catalysts from Google Search.

Boss's relevant context:
${memoryContext}

End with the exact line: "${DISCLAIMER}."`;

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const brief = response.text || `Morning systems online, Boss. ${DISCLAIMER}.`;

    return NextResponse.json({
      brief,
      disclaimer: DISCLAIMER,
      calendarSummary,
      youtubeSummary,
      watchlist,
    });
  } catch (error) {
    console.error("Morning Brief error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to generate morning brief." },
      { status: 500 }
    );
  }
}
