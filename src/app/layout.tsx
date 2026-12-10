import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CoinSpot Multi-Strategy Simulator",
  description:
    "Run and observe multiple simultaneous CoinSpot trailing-trend crypto simulations with live prices or synthetic volatility waves.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        {children}
      </body>
    </html>
  );
}
