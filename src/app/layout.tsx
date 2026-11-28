import type { Metadata, Viewport } from "next";
import { Space_Grotesk, Syne } from "next/font/google";
import { AppNav } from "@/components/AppNav";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import "./globals.css";

const display = Syne({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

const body = Space_Grotesk({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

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
  themeColor: "#07140f",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} h-full`}>
      <body className="min-h-full antialiased">
        <ServiceWorkerRegister />
        <div className="mx-auto min-h-full w-full max-w-3xl px-4 pb-28 pt-6 sm:px-6">
          {children}
        </div>
        <AppNav />
      </body>
    </html>
  );
}
