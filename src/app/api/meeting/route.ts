import { NextRequest, NextResponse } from "next/server";
import { Type } from "@google/genai";
import { GEMINI_MODEL, getGeminiClient } from "@/lib/gemini";

export async function POST(req: NextRequest) {
  try {
    const { transcript } = await req.json();
    const cleanTranscript = String(transcript || "").trim();

    if (!cleanTranscript) {
      return NextResponse.json({ error: "Meeting transcript is empty." }, { status: 400 });
    }

    const ai = getGeminiClient();
    const prompt = `You are ULTRON. Boss just finished a meeting or call. Analyze the transcript below and produce:
1. A crisp, executive summary (2-4 sentences).
2. Key action items (clear, actionable bullet strings).
3. A single concise memory entry (1-2 sentences) summarizing the meeting outcome and key action items for Boss's long-term memory.
4. A short spoken confirmation to Boss (1-2 sentences, calling them "Boss").

Transcript:
"""
${cleanTranscript}
"""`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            actionItems: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            memoryText: { type: Type.STRING },
            spokenReply: { type: Type.STRING },
          },
          required: ["summary", "actionItems", "memoryText", "spokenReply"],
        },
      },
    });

    const data = JSON.parse(response.text || "{}");
    return NextResponse.json(data);
  } catch (error) {
    console.error("Meeting API error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to summarize meeting." },
      { status: 500 }
    );
  }
}
