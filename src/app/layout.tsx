import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { TopNav } from "@/components/TopNav";

export const metadata: Metadata = {
  title: "ULTRON — Personal Voice AI",
  description:
    "Futuristic personal voice AI assistant powered by Gemini, ElevenLabs, Memory, Google Calendar & YouTube.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "ULTRON",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#ff3046",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#030305] text-zinc-100 bg-hud-grid font-sans selection:bg-[#ff3046]/30 selection:text-white">
        <ServiceWorkerRegister />
        <TopNav />
        <main className="flex-1 flex flex-col">{children}</main>
      </body>
    </html>
  );
}
