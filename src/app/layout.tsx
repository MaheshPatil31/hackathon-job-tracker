import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { ThemeProvider } from "@/components/ThemeProvider";
import { TrackerProvider } from "@/components/TrackerProvider";

export const metadata: Metadata = {
  title: "TrackForge — Hackathon & Job Tracker",
  description:
    "High-contrast local-first hackathon and job application tracker with automatic URL extraction.",
};

const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem('trackforge-obsidian-mode')||'obsidian';document.documentElement.setAttribute('data-theme',s);document.documentElement.classList.toggle('dark',s!=='paper');document.documentElement.style.colorScheme=s==='paper'?'light':'dark';}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="obsidian" className="dark h-full antialiased" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,200..900&family=JetBrains+Mono:wght@400;500;600&display=swap"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="h-full overflow-hidden">
        <ThemeProvider>
          <TrackerProvider>
            <AppShell>{children}</AppShell>
          </TrackerProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
