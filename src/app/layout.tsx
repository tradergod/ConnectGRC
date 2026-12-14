import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ConnectGrcProvider } from '@/components/ConnectGrcProvider';
import { AppShell } from '@/components/AppShell';

export const metadata: Metadata = {
  title: 'ConnectGRC — 구미 러닝 크루 무칩 대회 & 소셜 러닝',
  description:
    'GRC(Gumi Running Crew) 주간 5km/10km 무칩 대회 기록 측정, 가민·삼성워치 심박/케이던스 비교 분석, 크루 현황판 및 인스타형 피드 앱',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon-192.png',
    apple: '/icon-512.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'ConnectGRC',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#FF4D2E',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="min-h-screen bg-slate-100 text-slate-900 antialiased">
        <ConnectGrcProvider>
          <AppShell>{children}</AppShell>
        </ConnectGrcProvider>
      </body>
    </html>
  );
}
