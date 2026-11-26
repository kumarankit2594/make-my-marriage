import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const jakarta = localFont({
  src: "./fonts/plusjakartasans.woff2",
  weight: "400 700",
  variable: "--font-jakarta",
  display: "swap",
});

const dmSerif = localFont({
  src: "./fonts/dmserifdisplay.woff2",
  weight: "400",
  variable: "--font-dm-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Make My Marriage",
  description: "A shared wedding workspace for both families.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${jakarta.variable} ${dmSerif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
