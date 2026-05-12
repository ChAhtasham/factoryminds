import { unstable_cache } from 'next/cache';

import { createAdminClient } from '@/lib/supabase-admin';
import { createClient } from '@/lib/supabase';
import type { Tenant } from '@/types';

const TENANT_SELECT =
  'id, name, slug, industry_type, plan, is_active, logo_url, settings, created_at';

async function fetchTenantBySlug(tenantSlug: string) {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from('tenants')
      .select(TENANT_SELECT)
      .eq('slug', tenantSlug)
      .maybeSingle();

    if (error) {
      return null;
    }

    return (data ?? null) as Tenant | null;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('tenants')
    .select(TENANT_SELECT)
    .eq('slug', tenantSlug)
    .maybeSingle();

  if (error) {
    return null;
  }

  return (data ?? null) as Tenant | null;
}

async function fetchTenantSlugById(tenantId: string) {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from('tenants')
      .select('slug')
      .eq('id', tenantId)
      .maybeSingle();

    if (error) {
      return null;
    }

    return data?.slug ?? null;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('tenants')
    .select('slug')
    .eq('id', tenantId)
    .maybeSingle();

  if (error) {
    return null;
  }

  return data?.slug ?? null;
}

const getCachedTenantBySlug = process.env.SUPABASE_SERVICE_ROLE_KEY
  ? unstable_cache(fetchTenantBySlug, ['tenant-by-slug'], {
      revalidate: 300,
      tags: ['tenants'],
    })
  : null;

const getCachedTenantSlugById = process.env.SUPABASE_SERVICE_ROLE_KEY
  ? unstable_cache(fetchTenantSlugById, ['tenant-slug-by-id'], {
      revalidate: 300,
      tags: ['tenants'],
    })
  : null;

export async function getTenantBySlug(tenantSlug: string) {
  if (!tenantSlug) {
    return null;
  }

  if (getCachedTenantBySlug) {
    return getCachedTenantBySlug(tenantSlug);
  }

  return fetchTenantBySlug(tenantSlug);
}

export async function getTenantSlugById(tenantId: string) {
  if (!tenantId) {
    return null;
  }

  if (getCachedTenantSlugById) {
    return getCachedTenantSlugById(tenantId);
  }

  return fetchTenantSlugById(tenantId);
}
