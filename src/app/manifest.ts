import type { MetadataRoute } from "next";
import { playerHomePath } from "@/lib/player";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: playerHomePath,
    name: "Ascent Pickleball",
    short_name: "Ascent",
    description: "Book a court, join open play, and manage your Ascent player profile.",
    start_url: playerHomePath,
    scope: "/",
    display: "standalone",
    background_color: "#f4f5ed",
    theme_color: "#f4f5ed",
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
