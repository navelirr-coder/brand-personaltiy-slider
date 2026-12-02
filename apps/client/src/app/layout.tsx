import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Studio Haveli — Brand Personality Assessment",
  description: "Client brand personality assessment portal.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-black text-[#ececec] antialiased selection:bg-white/20 selection:text-white">
        {children}
      </body>
    </html>
  );
}
