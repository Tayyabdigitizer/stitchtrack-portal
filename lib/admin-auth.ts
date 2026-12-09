import { cookies } from 'next/headers';
import { getSupabaseAdmin } from './supabase-server';

export const ADMIN_COOKIE = 'stitchtrack_admin_session';

export async function getAdminEmail(): Promise<string | null> {
  const token = cookies().get(ADMIN_COOKIE)?.value;
  if (!token) return null;
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user?.email) return null;
  const email = data.user.email.toLowerCase();
  const { data: profile } = await admin
    .from('admin_profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle();
  return profile ? email : null;
}

export class UnauthorizedError extends Error {
  constructor() {
    super('UNAUTHORIZED');
  }
}

export async function requireAdmin(): Promise<string> {
  const email = await getAdminEmail();
  if (!email) throw new UnauthorizedError();
  return email;
}

export function actionError(error: unknown): { ok: false; error: string } {
  if (error instanceof UnauthorizedError) {
    return { ok: false, error: 'Your session has expired. Please sign in again.' };
  }
  console.error(error);
  return { ok: false, error: 'Something went wrong. Please try again.' };
}
