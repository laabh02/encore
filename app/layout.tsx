import type { Metadata } from "next";
import "./globals.css";
import "./experience.css";
import "./clay.css";
import "./usability-home.css";
import "./usability-device.css";
import "./usability-room.css";
import "./usability.css";
import {LanguageProvider} from "../components/language-provider";
import {StudioProvider} from "../components/studio-experience";

export const metadata: Metadata = {
  title: "Encore — A little more listening",
  description: "A little less scrolling. A little more listening. Meet a musician, request a song, and share a live music moment on Encore.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased"><LanguageProvider><StudioProvider>{children}</StudioProvider></LanguageProvider></body>
    </html>
  );
}
