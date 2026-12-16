import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { CHAT_STORAGE_KEY } from "@/lib/store";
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
  title: "My Voice Companion",
  description: "A calm chat for thinking out loud.",
};

// Reads the saved theme and sets the dark class before first paint.
const themeInitScript = `(function () {
  try {
    var raw = localStorage.getItem(${JSON.stringify(CHAT_STORAGE_KEY)});
    if (!raw) return;
    var saved = JSON.parse(raw);
    var theme =
      saved && saved.state && saved.state.settings && saved.state.settings.theme;
    if (theme === "dark") document.documentElement.classList.add("dark");
  } catch (e) {}
})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-dvh overflow-hidden antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body suppressHydrationWarning className="h-full overflow-hidden">
        {children}
      </body>
    </html>
  );
}
