import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { AppNav } from "@/components/AppNav";
import { AppearanceSwitch } from "@/components/AppearanceSwitch";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { appearanceBootstrap } from "@/lib/appearance";
import "./globals.css";

export const metadata: Metadata = {
  title: "Daypath — TECH FORWARD",
  description: "Your ticket, agenda, live slides, and gallery — no app download.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Daypath",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#f5f5f7",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceBootstrap }} />
      </head>
      <body className="min-h-full antialiased">
        <ServiceWorkerRegister />
        <div hidden><AppearanceSwitch /></div>
        <header className="app-topbar">
          <div className="app-topbar-inner">
            <Link href="/" className="app-wordmark">Daypath</Link>
            <div className="app-topbar-actions">
              <Link href="/profile" className="app-profile-link">Profile</Link>

            </div>
          </div>
        </header>
        <div className="app-content">
          {children}
        </div>
        <AppNav />
      </body>
    </html>
  );
}
