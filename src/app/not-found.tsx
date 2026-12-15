import './globals.css';

export default function GlobalNotFound() {
  return (
    <html lang="en" dir="ltr">
      <body className="flex min-h-dvh items-center justify-center bg-bg text-ink">
        <div className="text-center">
          <h1 className="display text-3xl font-bold uppercase">Page not found</h1>
          <p className="mt-2 text-sm text-muted">الصفحة غير موجودة</p>
          <a href="/" className="mt-6 inline-block rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white">UFC HUB</a>
        </div>
      </body>
    </html>
  );
}
