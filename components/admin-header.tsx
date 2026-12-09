'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Scissors, LogOut, LayoutDashboard, Archive } from 'lucide-react';
import { adminSignOut } from '@/lib/actions/admin';
import { cn } from '@/lib/utils';

export function AdminHeader({ adminEmail }: { adminEmail: string }) {
  const pathname = usePathname();
  const router = useRouter();

  const navItems = [
    { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/admin/completed', label: 'Completed Archive', icon: Archive },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-brand-900/10 bg-brand-800 text-white shadow-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/admin" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20">
            <Scissors className="h-4 w-4" />
          </span>
          <span className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight">StitchTrack</span>
            <span className="block text-[11px] font-medium uppercase tracking-widest text-white/60">
              Admin Console
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <nav className="hidden items-center gap-1 sm:flex">
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition',
                    active ? 'bg-white/15 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <item.icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <button
            type="button"
            onClick={async () => {
              await adminSignOut();
              router.push('/admin/login');
              router.refresh();
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-medium text-white transition hover:bg-white/20"
            title={adminEmail}
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      <nav className="flex items-center gap-1 border-t border-white/10 px-4 py-2 sm:hidden">
        {navItems.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition',
                active ? 'bg-white/15 text-white' : 'text-white/70'
              )}
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
