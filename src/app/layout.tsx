import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Press_Start_2P } from "next/font/google";
import "./globals.css";

const pressStart2P = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-pixel",
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Alexandria — Private 8-Bit Library",
  description:
    "Invite-only 8-bit RPG-themed private library for Standard Ebooks with one-tap Kindle and Google Drive delivery.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "Alexandria",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#120D0A",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${pressStart2P.variable} ${jetBrainsMono.variable}`}
    >
      <body className="min-h-screen overflow-x-hidden bg-[#120D0A] font-mono text-[#F5EBD6] antialiased selection:bg-[#F4C44E]/30 selection:text-[#F5EBD6]">
        {children}
      </body>
    </html>
  );
}
