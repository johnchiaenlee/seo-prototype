import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SEO Article Generator",
  description: "AI-powered SEO content pipeline — generate optimized articles from a single topic",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full antialiased">
        {children}
      </body>
    </html>
  );
}
