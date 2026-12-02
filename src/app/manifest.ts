import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ULTRON — Personal Voice AI",
    short_name: "ULTRON",
    description:
      "Futuristic personal voice AI assistant with Gemini, ElevenLabs, Memory, Calendar & YouTube.",
    start_url: "/",
    display: "standalone",
    background_color: "#030305",
    theme_color: "#ff3046",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
