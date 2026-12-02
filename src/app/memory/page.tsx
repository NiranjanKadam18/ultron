"use client";

import { useEffect, useState } from "react";
import {
  Brain,
  Check,
  Edit3,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import {
  addSingleMemory,
  deleteMemory,
  loadMemories,
  loadWatchlist,
  saveWatchlist,
  updateMemory,
} from "@/lib/memory-store";
import { MemoryCategory, MemoryItem } from "@/types/ultron";

const CATEGORIES: MemoryCategory[] = [
  "name",
  "goal",
  "preference",
  "person",
  "task",
  "meeting",
  "fact",
];

export default function MemoryPage() {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [filterCat, setFilterCat] = useState<MemoryCategory | "all">("all");
  const [search, setSearch] = useState("");
  const [newCategory, setNewCategory] = useState<MemoryCategory>("fact");
  const [newContent, setNewContent] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editCategory, setEditCategory] = useState<MemoryCategory>("fact");

  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [newTicker, setNewTicker] = useState("");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setMemories(loadMemories());
      setWatchlist(loadWatchlist());
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const handleAddMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    const updated = addSingleMemory(newCategory, newContent.trim());
    setMemories(updated);
    setNewContent("");
  };

  const startEdit = (m: MemoryItem) => {
    setEditingId(m.id);
    setEditContent(m.content);
    setEditCategory(m.category);
  };

  const saveEdit = (id: string) => {
    if (!editContent.trim()) return;
    const updated = updateMemory(id, {
      category: editCategory,
      content: editContent.trim(),
    });
    setMemories(updated);
    setEditingId(null);
  };

  const handleDelete = (id: string) => {
    setMemories(deleteMemory(id));
  };

  const handleAddTicker = (e: React.FormEvent) => {
    e.preventDefault();
    const ticker = newTicker.trim().toUpperCase();
    if (!ticker || watchlist.includes(ticker)) return;
    const next = [...watchlist, ticker];
    setWatchlist(next);
    saveWatchlist(next);
    setNewTicker("");
  };

  const removeTicker = (t: string) => {
    const next = watchlist.filter((item) => item !== t);
    setWatchlist(next);
    saveWatchlist(next);
  };

  const filtered = memories.filter((m) => {
    const matchCat = filterCat === "all" || m.category === filterCat;
    const matchSearch =
      !search.trim() ||
      m.content.toLowerCase().includes(search.toLowerCase()) ||
      m.category.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-wide text-white">
            <Brain className="h-5 w-5 text-[#ff3046]" />
            ULTRON MEMORY MATRIX
          </h1>
          <p className="text-xs text-zinc-400">
            Facts, goals, preferences, people, tasks &amp; meeting summaries automatically learned from your chats.
          </p>
        </div>
        <div className="font-mono text-xs text-[#00f0ff]">
          {memories.length} {memories.length === 1 ? "RECORD" : "RECORDS"} STORED
        </div>
      </div>

      {/* Watchlist Card for Morning Brief */}
      <section className="rounded-2xl border border-[#00f0ff]/25 bg-[#070b10]/85 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#00f0ff]">
            <TrendingUp className="h-4 w-4" />
            Morning Brief Stock Watchlist
          </h2>
          <span className="text-[11px] text-zinc-500">Used with Google Search grounding</span>
        </div>

        <div className="flex flex-wrap gap-2">
          {watchlist.map((t) => (
            <span
              key={t}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-3 py-1 font-mono text-xs text-[#00f0ff]"
            >
              {t}
              <button
                onClick={() => removeTicker(t)}
                className="hover:text-[#ff3046] cursor-pointer"
                title={`Remove ${t}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>

        <form onSubmit={handleAddTicker} className="flex gap-2">
          <input
            type="text"
            value={newTicker}
            onChange={(e) => setNewTicker(e.target.value)}
            placeholder="Add ticker (e.g. INFY.NS, TSLA, BTC)..."
            className="flex-1 rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-[#00f0ff]/60 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg bg-[#00f0ff]/20 border border-[#00f0ff]/40 px-3 py-1.5 text-xs font-medium text-[#00f0ff] hover:bg-[#00f0ff]/30 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </form>
      </section>

      {/* Add Memory Form */}
      <form
        onSubmit={handleAddMemory}
        className="rounded-2xl border border-white/10 bg-[#0b0a0e]/85 p-4 flex flex-col sm:flex-row gap-2.5"
      >
        <select
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
          className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-zinc-200 focus:border-[#ff3046] focus:outline-none"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c.toUpperCase()}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={newContent}
          onChange={(e) => setNewContent(e.target.value)}
          placeholder="Add a memory manually (e.g. My YouTube channel focuses on AI tutorials)..."
          className="flex-1 rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#ff3046] focus:outline-none"
        />

        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#ff3046] px-4 py-2 text-xs font-semibold text-white hover:bg-[#ff475b] transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Save Memory
        </button>
      </form>

      {/* Search & Category Filter */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search memories..."
            className="w-full rounded-full border border-white/10 bg-black/50 pl-8 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-[#00f0ff]/50 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setFilterCat("all")}
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
              filterCat === "all"
                ? "bg-[#ff3046] text-white"
                : "bg-white/5 text-zinc-400 hover:text-white"
            }`}
          >
            All
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setFilterCat(c)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium capitalize cursor-pointer ${
                filterCat === c
                  ? "bg-[#ff3046] text-white"
                  : "bg-white/5 text-zinc-400 hover:text-white"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Memory List */}
      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-xs text-zinc-500">
            No memories match your filter yet. Chat with Ultron or add one above!
          </div>
        ) : (
          filtered.map((m) => (
            <div
              key={m.id}
              className="rounded-xl border border-white/10 bg-[#0b0b10]/90 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[#ff3046]/40 transition-colors"
            >
              {editingId === m.id ? (
                <div className="flex-1 flex flex-col sm:flex-row gap-2">
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as MemoryCategory)}
                    className="rounded-lg border border-white/15 bg-black px-2.5 py-1.5 text-xs text-zinc-200"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c.toUpperCase()}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="flex-1 rounded-lg border border-[#00f0ff]/50 bg-black px-3 py-1.5 text-xs text-white focus:outline-none"
                  />
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => saveEdit(m.id)}
                      className="rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1.5 text-emerald-400 hover:bg-emerald-500/30 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="rounded-lg bg-white/5 border border-white/10 px-2.5 py-1.5 text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-[#00f0ff]/30 bg-[#00f0ff]/10 px-2 py-0.5 font-mono text-[10px] uppercase text-[#00f0ff]">
                        {m.category}
                      </span>
                      <span className="text-[10px] text-zinc-500">
                        {new Date(m.updatedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-sm text-zinc-200">{m.content}</p>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      onClick={() => startEdit(m)}
                      title="Edit"
                      className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-400 hover:border-[#00f0ff]/40 hover:text-[#00f0ff] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(m.id)}
                      title="Delete"
                      className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-400 hover:border-[#ff3046]/50 hover:text-[#ff3046] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
