"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Video,
} from "lucide-react";
import {
  CalendarEventItem,
  GoogleSessionInfo,
  YouTubeChannelStats,
  YouTubeCommentItem,
  YouTubeVideoItem,
} from "@/types/ultron";

interface VideoIdea {
  title: string;
  angle: string;
}

export default function GooglePage() {
  const [session, setSession] = useState<GoogleSessionInfo | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Calendar state
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [loadingCal, setLoadingCal] = useState(false);
  const [newSummary, setNewSummary] = useState("");
  const [newStart, setNewStart] = useState("");

  // YouTube state
  const [channel, setChannel] = useState<YouTubeChannelStats | null>(null);
  const [videos, setVideos] = useState<YouTubeVideoItem[]>([]);
  const [comments, setComments] = useState<YouTubeCommentItem[]>([]);
  const [loadingYt, setLoadingYt] = useState(false);
  const [ideas, setIdeas] = useState<VideoIdea[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loadingAi, setLoadingAi] = useState(false);
  const [postedIds, setPostedIds] = useState<Record<string, boolean>>({});

  const fetchCalendar = useCallback(async () => {
    setLoadingCal(true);
    try {
      const res = await fetch("/api/google/calendar");
      const data = await res.json();
      if (res.ok) setEvents(data.events || []);
    } finally {
      setLoadingCal(false);
    }
  }, []);

  const fetchYouTube = useCallback(async () => {
    setLoadingYt(true);
    try {
      const res = await fetch("/api/google/youtube");
      const data = await res.json();
      if (res.ok) {
        setChannel(data.channel || null);
        setVideos(data.videos || []);
        setComments(data.comments || []);
      } else {
        setStatusMsg(data.error || "Could not load YouTube data.");
      }
    } finally {
      setLoadingYt(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session")
      .then((res) => res.json())
      .then((data) => {
        if (active) setSession(data);
      })
      .catch(() => {
        if (active) {
          setSession({
            authenticated: false,
            scopes: [],
            hasCalendarWrite: false,
            hasYouTubeWrite: false,
          });
        }
      })
      .finally(() => {
        if (active) setLoadingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!session?.authenticated) return;
    let active = true;
    fetch("/api/google/calendar")
      .then((res) => res.json().then((d) => ({ ok: res.ok, d })))
      .then(({ ok, d }) => {
        if (active && ok) setEvents(d.events || []);
      })
      .catch(() => {});

    fetch("/api/google/youtube")
      .then((res) => res.json().then((d) => ({ ok: res.ok, d })))
      .then(({ ok, d }) => {
        if (!active) return;
        if (ok) {
          setChannel(d.channel || null);
          setVideos(d.videos || []);
          setComments(d.comments || []);
        } else {
          setStatusMsg(d.error || "Could not load YouTube data.");
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [session?.authenticated]);

  const handleLogout = async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setSession({
      authenticated: false,
      scopes: [],
      hasCalendarWrite: false,
      hasYouTubeWrite: false,
    });
    setEvents([]);
    setChannel(null);
    setVideos([]);
    setComments([]);
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSummary.trim() || !newStart) return;
    setStatusMsg(null);
    const startIso = new Date(newStart).toISOString();
    const res = await fetch("/api/google/calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        summary: newSummary.trim(),
        startIso,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
      }),
    });
    const data = await res.json();
    if (data.needsUpgrade && data.upgradeUrl) {
      window.location.assign(data.upgradeUrl);
      return;
    }
    if (res.ok) {
      setNewSummary("");
      setNewStart("");
      setStatusMsg("Calendar event created, Boss.");
      fetchCalendar();
    } else {
      setStatusMsg(data.error || "Failed to create event.");
    }
  };

  const generateYouTubeSuggestions = async () => {
    if (!channel) return;
    setLoadingAi(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/google/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "suggest",
          channel,
          videos,
          comments,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setIdeas(data.videoIdeas || []);
        const map: Record<string, string> = {};
        for (const d of data.commentDrafts || []) {
          map[d.commentId] = d.draftReply;
        }
        setDrafts(map);
      } else {
        setStatusMsg(data.error || "AI suggestion failed.");
      }
    } finally {
      setLoadingAi(false);
    }
  };

  const approveAndPostReply = async (commentId: string) => {
    const text = (drafts[commentId] || "").trim();
    if (!text) return;
    setStatusMsg(null);
    const res = await fetch("/api/google/youtube", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reply",
        parentId: commentId,
        text,
      }),
    });
    const data = await res.json();
    if (data.needsUpgrade && data.upgradeUrl) {
      window.location.assign(data.upgradeUrl);
      return;
    }
    if (res.ok) {
      setPostedIds((prev) => ({ ...prev, [commentId]: true }));
      setStatusMsg("Approved reply posted to YouTube.");
    } else {
      setStatusMsg(data.error || "Failed to post reply.");
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 space-y-6">
      {/* OAuth Status Card */}
      <section className="rounded-2xl border border-white/10 bg-[#0b0a0f]/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-lg font-bold text-white">
            <ShieldCheck className="h-5 w-5 text-[#00f0ff]" />
            GOOGLE COMMAND LINK
          </h1>
          {loadingSession ? (
            <p className="text-xs text-zinc-400">Checking session...</p>
          ) : session?.authenticated ? (
            <div className="space-y-1">
              <p className="text-xs text-emerald-400">
                Connected as {session.user?.name || session.user?.email || "Boss"}
              </p>
              <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                <span className="rounded border border-[#00f0ff]/30 bg-[#00f0ff]/10 px-2 py-0.5 text-[#00f0ff]">
                  READ-ONLY ACTIVE
                </span>
                {session.hasCalendarWrite ? (
                  <span className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                    CALENDAR WRITE
                  </span>
                ) : (
                  <a
                    href="/api/auth/google?upgrade=calendar"
                    className="rounded border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-amber-300 hover:bg-amber-400/20"
                  >
                    + Enable Calendar Write
                  </a>
                )}
                {session.hasYouTubeWrite ? (
                  <span className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                    YOUTUBE REPLY WRITE
                  </span>
                ) : (
                  <a
                    href="/api/auth/google?upgrade=youtube"
                    className="rounded border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-amber-300 hover:bg-amber-400/20"
                  >
                    + Enable YouTube Reply
                  </a>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-zinc-400">
              Sign in with Google (read-only scopes first) to unlock YouTube Studio &amp; Calendar.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {session?.authenticated ? (
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-300 hover:border-[#ff3046]/50 hover:text-[#ff3046] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Disconnect
            </button>
          ) : (
            <a
              href="/api/auth/google"
              className="inline-flex items-center gap-2 rounded-full bg-[#ff3046] px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_20px_rgba(255,48,70,0.4)] hover:bg-[#ff475b] transition-all"
            >
              Sign in with Google (Read-Only)
            </a>
          )}
        </div>
      </section>

      {statusMsg && (
        <div className="rounded-xl border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-4 py-2.5 text-xs text-[#00f0ff]">
          {statusMsg}
        </div>
      )}

      {session?.authenticated && (
        <>
          {/* Google Calendar Section */}
          <section className="rounded-2xl border border-white/10 bg-[#0b0b10]/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Calendar className="h-4 w-4 text-[#00f0ff]" />
                Today&apos;s Google Calendar
              </h2>
              <button
                onClick={fetchCalendar}
                disabled={loadingCal}
                className="text-xs text-zinc-400 hover:text-[#00f0ff] inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingCal ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>

            {events.length === 0 ? (
              <p className="text-xs text-zinc-500">No events scheduled for today.</p>
            ) : (
              <div className="space-y-2">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-medium text-zinc-100">{ev.summary}</p>
                      <p className="text-[11px] text-zinc-400">
                        {ev.start ? new Date(ev.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "All day"}
                        {ev.end ? ` – ${new Date(ev.end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}
                      </p>
                    </div>
                    {ev.htmlLink && (
                      <a
                        href={ev.htmlLink}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#00f0ff] hover:underline inline-flex items-center gap-1"
                      >
                        Open <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Quick Create Event */}
            <form onSubmit={handleCreateEvent} className="pt-2 border-t border-white/10 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                placeholder="New meeting title..."
                className="flex-1 rounded-lg border border-white/15 bg-black/60 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-[#00f0ff] focus:outline-none"
              />
              <input
                type="datetime-local"
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                className="rounded-lg border border-white/15 bg-black/60 px-3 py-1.5 text-xs text-zinc-200 focus:border-[#00f0ff] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#00f0ff]/20 border border-[#00f0ff]/40 px-3.5 py-1.5 text-xs font-medium text-[#00f0ff] hover:bg-[#00f0ff]/30 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Event
              </button>
            </form>
          </section>

          {/* YouTube Studio Section */}
          <section className="rounded-2xl border border-white/10 bg-[#0b0b10]/90 p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Video className="h-4 w-4 text-[#ff3046]" />
                YouTube Data API v3
              </h2>
              <div className="flex items-center gap-2">
                <button
                  onClick={generateYouTubeSuggestions}
                  disabled={loadingAi || !channel}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#ff3046] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#ff475b] disabled:opacity-40 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {loadingAi ? "Analyzing..." : "Suggest Ideas & Draft Replies"}
                </button>
                <button
                  onClick={fetchYouTube}
                  disabled={loadingYt}
                  className="text-xs text-zinc-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingYt ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            {channel && (
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                  <p className="text-[10px] font-mono uppercase text-zinc-500">Subscribers</p>
                  <p className="text-lg font-bold text-white">
                    {Number(channel.subscriberCount).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                  <p className="text-[10px] font-mono uppercase text-zinc-500">Total Views</p>
                  <p className="text-lg font-bold text-[#00f0ff]">
                    {Number(channel.viewCount).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                  <p className="text-[10px] font-mono uppercase text-zinc-500">Videos</p>
                  <p className="text-lg font-bold text-[#ff3046]">
                    {Number(channel.videoCount).toLocaleString()}
                  </p>
                </div>
              </div>
            )}

            {/* AI Video Ideas */}
            {ideas.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-mono text-xs uppercase tracking-wider text-[#00f0ff]">
                  Ultron Video Ideas &amp; Titles
                </h3>
                <div className="grid gap-2">
                  {ideas.map((idea, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#00f0ff]/30 bg-[#00f0ff]/5 p-3 text-xs"
                    >
                      <p className="font-semibold text-white">{idea.title}</p>
                      <p className="mt-0.5 text-zinc-400">{idea.angle}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Latest Videos */}
            {videos.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-mono text-xs uppercase tracking-wider text-zinc-400">
                  Latest Videos
                </h3>
                <div className="space-y-2">
                  {videos.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-zinc-200 pr-4">{v.title}</span>
                      <span className="shrink-0 font-mono text-[11px] text-zinc-400">
                        {Number(v.viewCount).toLocaleString()} views • {v.likeCount} likes
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Top Comments + Approval-Gated Draft Replies */}
            {comments.length > 0 && (
              <div className="space-y-3">
                <h3 className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-zinc-400">
                  <MessageSquare className="h-3.5 w-3.5 text-[#ff3046]" />
                  Top Comments (Approve Before Posting)
                </h3>
                {comments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-white/10 bg-black/40 p-3.5 space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between text-zinc-400">
                      <span className="font-semibold text-zinc-200">{c.authorName}</span>
                      <span className="text-[10px] truncate max-w-[200px]">{c.videoTitle}</span>
                    </div>
                    <p className="text-zinc-300" dangerouslySetInnerHTML={{ __html: c.text }} />

                    {drafts[c.id] !== undefined && (
                      <div className="space-y-2 pt-2 border-t border-white/10">
                        <textarea
                          rows={2}
                          value={drafts[c.id]}
                          onChange={(e) =>
                            setDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))
                          }
                          className="w-full rounded-lg border border-[#00f0ff]/30 bg-[#05080d] p-2 text-xs text-white focus:outline-none"
                        />
                        {postedIds[c.id] ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Posted
                          </span>
                        ) : (
                          <button
                            onClick={() => approveAndPostReply(c.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff3046] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#ff475b] cursor-pointer"
                          >
                            Approve &amp; Post Reply
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
