import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'JARVIS — Personal AI Voice & Desktop Automation Assistant',
  description:
    'Intelligent bilingual (English & Telugu-English) AI assistant with voice control, Playwright browser automation, and local Windows desktop automation.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="jarvis-bg jarvis-grid min-h-screen text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
