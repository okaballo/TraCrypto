import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TraCrypto",
  description: "Live crypto prices, key levels, and news impact",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <footer className="px-4 py-6 text-center text-xs text-neutral-500">
          Not financial advice. Prices from Binance, news from public RSS feeds, analyst targets from published reports. AI explanations are automated and may be wrong.
        </footer>
      </body>
    </html>
  );
}
