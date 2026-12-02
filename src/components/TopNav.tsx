"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brain, Cpu, Globe } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Core", icon: Cpu },
  { href: "/memory", label: "Memory", icon: Brain },
  { href: "/google", label: "Google", icon: Globe },
];

export function TopNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#050508]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#ff3046] opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-[#ff3046] shadow-[0_0_10px_#ff3046]" />
          </span>
          <span className="font-mono text-sm font-bold tracking-[0.25em] text-white group-hover:text-[#ff3046] transition-colors">
            ULTRON
          </span>
          <span className="hidden sm:inline-block rounded border border-[#00f0ff]/30 bg-[#00f0ff]/10 px-1.5 py-0.5 font-mono text-[10px] tracking-widest text-[#00f0ff]">
            ONLINE
          </span>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium tracking-wide transition-all ${
                  active
                    ? "border border-[#ff3046]/60 bg-[#ff3046]/15 text-white shadow-[0_0_16px_rgba(255,48,70,0.3)]"
                    : "border border-white/10 bg-white/5 text-zinc-400 hover:border-[#00f0ff]/40 hover:text-[#00f0ff]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
