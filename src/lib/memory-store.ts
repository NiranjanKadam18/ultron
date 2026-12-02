import { MemoryCategory, MemoryItem } from "@/types/ultron";

const MEMORY_KEY = "ultron_memories_v1";
const WATCHLIST_KEY = "ultron_watchlist_v1";

export const DEFAULT_WATCHLIST = ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "NVDA", "AAPL"];

export function loadMemories(): MemoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(MEMORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMemories(memories: MemoryItem[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(MEMORY_KEY, JSON.stringify(memories));
}

export function addMemoriesFromExtraction(
  extracted: { category: MemoryCategory; content: string }[]
): MemoryItem[] {
  if (!extracted || extracted.length === 0) return loadMemories();
  const existing = loadMemories();
  const now = new Date().toISOString();
  const updated = [...existing];

  for (const item of extracted) {
    const clean = item.content.trim();
    if (!clean) continue;
    const isDuplicate = updated.some(
      (m) =>
        m.content.toLowerCase() === clean.toLowerCase() ||
        (m.category === item.category &&
          m.content.toLowerCase().includes(clean.toLowerCase()))
    );
    if (!isDuplicate) {
      updated.unshift({
        id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
        category: item.category || "fact",
        content: clean,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  saveMemories(updated);
  return updated;
}

export function addSingleMemory(category: MemoryCategory, content: string): MemoryItem[] {
  return addMemoriesFromExtraction([{ category, content }]);
}

export function updateMemory(
  id: string,
  patch: Partial<Pick<MemoryItem, "category" | "content">>
): MemoryItem[] {
  const existing = loadMemories();
  const now = new Date().toISOString();
  const updated = existing.map((m) =>
    m.id === id ? { ...m, ...patch, updatedAt: now } : m
  );
  saveMemories(updated);
  return updated;
}

export function deleteMemory(id: string): MemoryItem[] {
  const existing = loadMemories();
  const updated = existing.filter((m) => m.id !== id);
  saveMemories(updated);
  return updated;
}

/**
 * Selects the most relevant memories for a given prompt:
 * Always includes core identity/preferences ("name", "goal", "preference"),
 * plus keyword-matched items from tasks, people, meetings, and facts,
 * capped at 25 items to keep prompts lean and fast.
 */
export function getRelevantMemories(query: string, limit = 25): MemoryItem[] {
  const all = loadMemories();
  if (all.length <= limit) return all;

  const words = query
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2);

  const scored = all.map((m) => {
    let score = 0;
    if (m.category === "name") score += 10;
    if (m.category === "goal" || m.category === "preference") score += 4;
    const lower = m.content.toLowerCase();
    for (const w of words) {
      if (lower.includes(w)) score += 5;
    }
    return { item: m, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}

export function loadWatchlist(): string[] {
  if (typeof window === "undefined") return DEFAULT_WATCHLIST;
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    if (!raw) return DEFAULT_WATCHLIST;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_WATCHLIST;
  } catch {
    return DEFAULT_WATCHLIST;
  }
}

export function saveWatchlist(tickers: string[]): void {
  if (typeof window === "undefined") return;
  const cleaned = tickers.map((t) => t.trim().toUpperCase()).filter(Boolean);
  localStorage.setItem(WATCHLIST_KEY, JSON.stringify(cleaned));
}
