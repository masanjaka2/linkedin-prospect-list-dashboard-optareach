import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LinkedIn Prospect List Explorer | OptaReach",
  description: "Explore LinkedIn prospect lists and lead records through a server-side OptaReach API integration.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
