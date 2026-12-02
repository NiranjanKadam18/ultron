export type MemoryCategory =
  | "name"
  | "goal"
  | "preference"
  | "person"
  | "task"
  | "meeting"
  | "fact";

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export type CoreState = "idle" | "listening" | "thinking" | "speaking";

export interface ChatActionIntent {
  type: "create_calendar_event" | "read_calendar" | "read_youtube";
  event?: {
    summary: string;
    startIso: string;
    endIso: string;
    description?: string;
  };
}

export interface ChatMessage {
  id: string;
  role: "user" | "ultron";
  content: string;
  timestamp: string;
  badge?: string;
  disclaimer?: string;
  newMemories?: { category: MemoryCategory; content: string }[];
  calendarResult?: {
    status: "created" | "needs_upgrade" | "needs_auth" | "error";
    summary?: string;
    link?: string;
    upgradeUrl?: string;
    message?: string;
  };
}

export interface GoogleSessionInfo {
  authenticated: boolean;
  user?: {
    name?: string;
    email?: string;
    picture?: string;
  };
  scopes: string[];
  hasCalendarWrite: boolean;
  hasYouTubeWrite: boolean;
}

export interface YouTubeChannelStats {
  id: string;
  title: string;
  thumbnail?: string;
  subscriberCount: string;
  viewCount: string;
  videoCount: string;
}

export interface YouTubeVideoItem {
  id: string;
  title: string;
  publishedAt: string;
  thumbnail?: string;
  viewCount: string;
  likeCount: string;
  commentCount: string;
}

export interface YouTubeCommentItem {
  id: string;
  videoId: string;
  videoTitle: string;
  authorName: string;
  text: string;
  likeCount: number;
  publishedAt: string;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  start: string;
  end: string;
  htmlLink?: string;
  location?: string;
  meetLink?: string;
}
