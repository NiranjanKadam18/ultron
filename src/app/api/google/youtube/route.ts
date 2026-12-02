import { NextRequest, NextResponse } from "next/server";
import { Type } from "@google/genai";
import { GEMINI_MODEL, getGeminiClient } from "@/lib/gemini";
import {
  YOUTUBE_WRITE_SCOPE,
  getValidGoogleSession,
  hasScope,
} from "@/lib/google-auth";
import {
  YouTubeChannelStats,
  YouTubeCommentItem,
  YouTubeVideoItem,
} from "@/types/ultron";

export async function GET() {
  const session = await getValidGoogleSession();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated with Google." }, { status: 401 });
  }

  try {
    const headers = { Authorization: `Bearer ${session.access_token}` };

    const chRes = await fetch(
      "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true",
      { headers }
    );
    if (!chRes.ok) {
      const err = await chRes.text();
      return NextResponse.json({ error: `YouTube API error: ${err}` }, { status: chRes.status });
    }
    const chData = await chRes.json();
    const ch = chData.items?.[0];
    if (!ch) {
      return NextResponse.json({ error: "No YouTube channel found for this account." }, { status: 404 });
    }

    const channel: YouTubeChannelStats = {
      id: ch.id,
      title: ch.snippet?.title || "My Channel",
      thumbnail: ch.snippet?.thumbnails?.default?.url,
      subscriberCount: ch.statistics?.subscriberCount || "0",
      viewCount: ch.statistics?.viewCount || "0",
      videoCount: ch.statistics?.videoCount || "0",
    };

    const uploadsPlaylistId = ch.contentDetails?.relatedPlaylists?.uploads;
    let videos: YouTubeVideoItem[] = [];
    const comments: YouTubeCommentItem[] = [];

    if (uploadsPlaylistId) {
      const plRes = await fetch(
        `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${encodeURIComponent(
          uploadsPlaylistId
        )}&maxResults=5`,
        { headers }
      );
      if (plRes.ok) {
        const plData = await plRes.json();
        const videoIds = (plData.items || [])
          .map((item: { snippet?: { resourceId?: { videoId?: string } } }) => item.snippet?.resourceId?.videoId)
          .filter(Boolean) as string[];

        if (videoIds.length > 0) {
          const vRes = await fetch(
            `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoIds.join(",")}`,
            { headers }
          );
          if (vRes.ok) {
            const vData = await vRes.json();
            videos = (vData.items || []).map(
              (v: {
                id: string;
                snippet?: {
                  title?: string;
                  publishedAt?: string;
                  thumbnails?: { medium?: { url?: string } };
                };
                statistics?: {
                  viewCount?: string;
                  likeCount?: string;
                  commentCount?: string;
                };
              }) => ({
                id: v.id,
                title: v.snippet?.title || "Untitled",
                publishedAt: v.snippet?.publishedAt || "",
                thumbnail: v.snippet?.thumbnails?.medium?.url,
                viewCount: v.statistics?.viewCount || "0",
                likeCount: v.statistics?.likeCount || "0",
                commentCount: v.statistics?.commentCount || "0",
              })
            );
          }

          // Fetch top comments for latest 2 videos
          for (const vid of videos.slice(0, 2)) {
            const cRes = await fetch(
              `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=${encodeURIComponent(
                vid.id
              )}&order=relevance&maxResults=5`,
              { headers }
            );
            if (cRes.ok) {
              const cData = await cRes.json();
              for (const thread of cData.items || []) {
                const top = thread.snippet?.topLevelComment;
                if (top) {
                  comments.push({
                    id: top.id,
                    videoId: vid.id,
                    videoTitle: vid.title,
                    authorName: top.snippet?.authorDisplayName || "Viewer",
                    text: top.snippet?.textDisplay || "",
                    likeCount: top.snippet?.likeCount || 0,
                    publishedAt: top.snippet?.publishedAt || "",
                  });
                }
              }
            }
          }
        }
      }
    }

    return NextResponse.json({
      channel,
      videos,
      comments,
      hasWriteAccess: hasScope(session, YOUTUBE_WRITE_SCOPE),
    });
  } catch (error) {
    console.error("YouTube GET error:", error);
    return NextResponse.json({ error: "Failed to fetch YouTube data." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getValidGoogleSession();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated with Google." }, { status: 401 });
  }

  try {
    const body = await req.json();

    if (body.action === "suggest") {
      const { channel, videos, comments } = body;
      const ai = getGeminiClient();

      const prompt = `You are ULTRON advising Boss on their YouTube channel "${channel?.title || "Channel"}".
Channel stats: ${channel?.subscriberCount || 0} subscribers, ${channel?.viewCount || 0} total views, ${channel?.videoCount || 0} videos.
Recent videos:
${(videos || []).map((v: YouTubeVideoItem) => `- "${v.title}" (${v.viewCount} views, ${v.likeCount} likes)`).join("\n")}

Top comments:
${(comments || []).map((c: YouTubeCommentItem) => `- [ID:${c.id}] ${c.authorName} on "${c.videoTitle}": "${c.text}"`).join("\n")}

Tasks:
1. Suggest 3 high-CTR next video ideas with punchy titles and a 1-sentence hook/angle.
2. Draft smart, warm, engaging replies for each comment (match the commenter's language, English or Hinglish).`;

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              videoIdeas: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    angle: { type: Type.STRING },
                  },
                  required: ["title", "angle"],
                },
              },
              commentDrafts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    commentId: { type: Type.STRING },
                    draftReply: { type: Type.STRING },
                  },
                  required: ["commentId", "draftReply"],
                },
              },
            },
            required: ["videoIdeas", "commentDrafts"],
          },
        },
      });

      return NextResponse.json(JSON.parse(response.text || "{}"));
    }

    if (body.action === "reply") {
      if (!hasScope(session, YOUTUBE_WRITE_SCOPE)) {
        return NextResponse.json(
          {
            needsUpgrade: true,
            upgradeUrl: "/api/auth/google?upgrade=youtube",
            error: "YouTube write permission is required to post replies.",
          },
          { status: 403 }
        );
      }

      const { parentId, text } = body;
      if (!parentId || !text) {
        return NextResponse.json({ error: "parentId and text are required." }, { status: 400 });
      }

      const postRes = await fetch(
        "https://www.googleapis.com/youtube/v3/comments?part=snippet",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            snippet: {
              parentId,
              textOriginal: text,
            },
          }),
        }
      );

      if (!postRes.ok) {
        const err = await postRes.text();
        return NextResponse.json({ error: `Failed to post reply: ${err}` }, { status: postRes.status });
      }

      const posted = await postRes.json();
      return NextResponse.json({ ok: true, comment: posted });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    console.error("YouTube POST error:", error);
    return NextResponse.json({ error: "YouTube operation failed." }, { status: 500 });
  }
}
