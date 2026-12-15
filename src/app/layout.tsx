import type { ReactNode } from 'react';

// The real root layout lives in app/[locale]/layout.tsx (it renders <html lang dir>).
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
