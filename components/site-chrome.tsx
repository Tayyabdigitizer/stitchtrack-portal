import Link from 'next/link';
import { Scissors, ArrowLeft } from 'lucide-react';

export function SiteHeader({ backHref }: { backHref?: string }) {
  return (
    <header className="sticky top-0 z-40 border-b border-brand-900/10 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-800 text-white shadow-sm">
            <Scissors className="h-4 w-4" strokeWidth={2} />
          </span>
          <span className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight text-brand-900">
              StitchTrack
            </span>
            <span className="block text-[11px] font-medium uppercase tracking-widest text-brand-600/70">
              Digitizing Studio
            </span>
          </span>
        </Link>
        {backHref ? (
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1.5 text-sm font-medium text-brand-800 transition hover:bg-brand-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </Link>
        ) : null}
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-brand-900/10 bg-white py-8">
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-1 px-4 text-center sm:px-6">
        <p className="text-sm font-medium text-brand-900">StitchTrack Digitizing Studio</p>
        <p className="text-xs text-muted-foreground">
          Embroidery digitizing & vector tracing, delivered fast.
        </p>
      </div>
    </footer>
  );
}
