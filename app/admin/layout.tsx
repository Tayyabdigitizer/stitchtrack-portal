import { redirect } from 'next/navigation';
import { getAdminEmail } from '@/lib/admin-auth';
import { AdminHeader } from '@/components/admin-header';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const adminEmail = await getAdminEmail();
  if (!adminEmail) {
    redirect('/admin/login');
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AdminHeader adminEmail={adminEmail} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
