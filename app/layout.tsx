import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Logic Mindmap",
  description: "Web 项目逻辑思维导图工具",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
