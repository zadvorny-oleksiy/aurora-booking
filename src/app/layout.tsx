import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SiteHeader } from "@/components/site-header";

import "./globals.css";

// Exposed as --font-sans / --font-geist-mono, which globals.css maps to Tailwind's font-sans / font-mono.
const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Aurora Studio — Online Booking (Portfolio Demo)",
    template: "%s · Aurora Studio",
  },
  description:
    "Portfolio demo of an online booking service for small businesses. Aurora Studio is a fictional salon.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
