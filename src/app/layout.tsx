import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Smart Roster Management System — D2C CX Operations",
  description:
    "Constraint-aware monthly roster generation, conflict detection, and multi-brand coverage management.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
