import type { Metadata } from "next";
import "./globals.css";
import { StoreProvider } from "@/components/StoreProvider";
import { Shell } from "@/components/Shell";
import { themeBootScript } from "@/lib/theme";
import { IBM_Plex_Sans_Condensed } from "next/font/google";

// Font of the bold summary line on Timesheet rows. next/font downloads it while building and serves
// it from the app itself, so it looks the same on every computer.
const summaryFont = IBM_Plex_Sans_Condensed({ weight: "600", subsets: ["latin"], display: "swap", variable: "--font-summary" });

export const metadata: Metadata = {
  title: "Tempo · Time Tracker",
  description: "Track where your time goes, project by project.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={summaryFont.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="antialiased">
        <StoreProvider>
          <Shell>{children}</Shell>
        </StoreProvider>
      </body>
    </html>
  );
}
