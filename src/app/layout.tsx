import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, DM_Sans, DM_Serif_Display } from "next/font/google";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { PlayerNavigation } from "@/components/player-navigation";
import { PlayerServiceWorker } from "@/components/player-service-worker";
import { AchievementEvents } from "@/components/club/achievement-events";
import { ToastProvider } from "@/components/toast";
import { getSession } from "@/lib/data";
import "./globals.css";
import "./console.css";
import "./workspace.css";
import "./dashboard.css";

const body = DM_Sans({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});
const display = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});
const admin = DM_Sans({
  subsets: ["latin"],
  variable: "--font-admin",
  display: "swap",
  preload: false,
});
const serif = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
  preload: false,
});
export const metadata: Metadata = {
  title: {
    default: "Ascent Pickleball — Higher together.",
    template: "%s | Ascent Pickleball",
  },
  description:
    "Your next great game starts here. Explore Ascent Pickleball’s two courts, find your time, and get your crew together.",
  icons: {
    icon: { url: "/icon.png", type: "image/png", sizes: "64x64" },
    apple: "/pwa/icon-192.png",
  },
};

export const viewport: Viewport = { themeColor: "#f4f5ed", viewportFit: "cover" };
export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { user, staff } = await getSession();
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className={`${body.variable} ${display.variable} ${serif.variable} ${admin.variable}`}>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Header signedIn={Boolean(user)} staff={staff} />
        <ToastProvider>
          {user && !staff && !user.is_anonymous ? (
            <AchievementEvents key={user.id} userId={user.id}>{children}</AchievementEvents>
          ) : children}
        </ToastProvider>
        {user && !staff && <Suspense><PlayerNavigation /></Suspense>}
        <Footer signedIn={Boolean(user)} staff={staff} year={new Date().getFullYear()} />
        <PlayerServiceWorker />
      </body>
    </html>
  );
}
