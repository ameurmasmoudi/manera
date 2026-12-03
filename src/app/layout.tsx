import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import { Nav } from "@/components/nav";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Manera",
  description: "Your personal stylist, working with the clothes you own.",
};

export const viewport: Viewport = {
  // Always bouton's deep green, whatever the phone's light/dark setting.
  themeColor: "#1f4a38",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${bricolage.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        {/* The nav reads the URL to highlight the current page, so it streams in after the static shell. */}
        <Suspense fallback={<div className="hidden h-16 md:block" />}>
          <Nav />
        </Suspense>
        <div className="flex flex-1 flex-col pb-20 md:pb-0">{children}</div>
      </body>
    </html>
  );
}
