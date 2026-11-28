import type { Metadata } from "next";
import Script from "next/script";
import { Suspense } from "react";
import { Header } from "@/components/header";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "FlashBid — Real-time auctions",
    template: "%s | FlashBid",
  },
  description:
    "Bid fast, bid live. FlashBid is a real-time auction floor with anti-sniping protection and instant updates.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className="h-full"
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        <Script id="flashbid-theme" strategy="beforeInteractive">
          {`(function(){try{var t=localStorage.getItem("flashbid-theme");if(t!=="dark"&&t!=="light"){t=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"}document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`}
        </Script>
        <Providers>
          <Suspense fallback={<div className="h-16 border-b border-line" />}>
            <Header />
          </Suspense>
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
            {children}
          </main>
          <footer className="border-t border-line px-4 py-6 text-center text-[11px] font-semibold tracking-wider text-subtle">
            FLASHBID · SIMULATED CREDITS · NO REAL MONEY CHANGES HANDS
          </footer>
        </Providers>
      </body>
    </html>
  );
}
