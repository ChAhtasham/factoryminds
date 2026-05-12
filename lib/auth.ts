import { cache } from 'react';
import { redirect } from 'next/navigation';
import type { User } from '@supabase/supabase-js';

import { createClient } from '@/lib/supabase';
import { getTenantSlugById } from '@/lib/tenant';
import type { Profile } from '@/types';

type SessionProfile = Pick<
  Profile,
  'id' | 'email' | 'full_name' | 'avatar_url' | 'role' | 'tenant_id' | 'is_active'
>;

type SessionContext = {
  profile: SessionProfile | null;
  tenantSlug: string | null;
  user: User | null;
};

type AuthenticatedSessionContext = {
  profile: SessionProfile;
  tenantSlug: string | null;
  user: User;
};

export const getSessionContext = cache(async (): Promise<SessionContext> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      user: null,
      profile: null,
      tenantSlug: null,
    };
  }

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, avatar_url, role, tenant_id, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (error || !profile || !profile.is_active) {
    return {
      user,
      profile: null,
      tenantSlug: null,
    };
  }

  const tenantSlug = profile.tenant_id
    ? await getTenantSlugById(profile.tenant_id)
    : null;

  return {
    user,
    profile: profile as SessionProfile,
    tenantSlug,
  };
});

export async function requireSessionContext() {
  const context = await getSessionContext();

  if (!context.user || !context.profile) {
    redirect('/login');
  }

  return context as AuthenticatedSessionContext;
}

export async function requireTenantAccess(tenantSlug: string) {
  const context = await requireSessionContext();

  if (context.profile.role === 'superadmin') {
    redirect('/superadmin/dashboard');
  }

  if (context.tenantSlug !== tenantSlug) {
    if (context.tenantSlug) {
      redirect(`/${context.tenantSlug}/dashboard`);
    }

    redirect('/login');
  }

  return context;
}

export async function requireSuperadmin() {
  const context = await requireSessionContext();

  if (context.profile.role !== 'superadmin') {
    if (context.tenantSlug) {
      redirect(`/${context.tenantSlug}/dashboard`);
    }

    redirect('/login');
  }

  return context;
}
