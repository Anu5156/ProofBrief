import type { Metadata, Viewport } from "next";
import "@fontsource/marcellus/400.css";
import "@fontsource-variable/albert-sans/wght.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "ProofBrief: no quote, no confirmation",
  description: "Turn a vague client request into a clear brief, with proof for every confirmed point.",
};
export const viewport: Viewport = { themeColor: "#0b1430" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
