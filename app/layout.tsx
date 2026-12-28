import type { Metadata, Viewport } from "next";
import { Fraunces, Manrope } from "next/font/google";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "PropElite — Where Dreams Find Their Address",
    template: "%s · PropElite",
  },
  description:
    "PropElite gives real estate agencies and consultants their own AI-powered website assistant. Manage listings, answer buyers, book viewings and automate follow-ups in one place.",
  keywords: ["real estate software", "AI assistant for real estate", "real estate agency website", "property lead management"],
};

export const viewport: Viewport = {
  themeColor: "#163f33",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${manrope.variable} ${fraunces.variable}`}>
      <body>{children}</body>
    </html>
  );
}
