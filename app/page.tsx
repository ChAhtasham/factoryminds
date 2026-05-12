import { requireSessionContext } from '@/lib/auth';
import { redirect } from 'next/navigation';

export default async function HomePage() {
  const { profile, tenantSlug } = await requireSessionContext();

  if (profile?.role === 'superadmin') {
    redirect('/superadmin/dashboard');
  }

  if (tenantSlug) {
    redirect(`/${tenantSlug}/dashboard`);
  }

  redirect('/login');
}
