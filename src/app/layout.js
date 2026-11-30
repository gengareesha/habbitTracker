import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { TeeshaProvider } from "@/context/TeeshaContext";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "HABITS",
  description: "Track habits, sleep, and earnings.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={`${geist.variable} ${geistMono.variable} antialiased`}>
        <TeeshaProvider>
          {children}
        </TeeshaProvider>
      </body>
    </html>
  );
}
