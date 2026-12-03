import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "山岸ロジスターズ",
  description: "山岸ロジスターズ 野球チームデータ分析・管理システム",
  applicationName: "山岸ロジスターズ",
  appleWebApp: {
    capable: true,
    title: "山岸ロジスターズ",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: "/logo.jpg",
    apple: "/logo.jpg",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="ja"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col overflow-x-hidden w-full max-w-[100vw]">
        {children}
      </body>
    </html>
  );
}