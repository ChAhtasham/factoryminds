-- FIX RECURSIVE POLICIES ON PROFILES
-- Description: Replaces recursive profile policies with non-recursive versions using a helper function

-- 1. Helper function to get the current user's role/tenant without triggering RLS
-- This function runs with SECURITY DEFINER (bypassing RLS)
CREATE OR REPLACE FUNCTION public.get_auth_user_data()
RETURNS jsonb AS $$
DECLARE
  v_data jsonb;
BEGIN
  SELECT jsonb_build_object(
    'role', role,
    'tenant_id', tenant_id
  ) INTO v_data
  FROM public.profiles
  WHERE id = auth.uid();
  
  RETURN v_data;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Drop problematic policies
DROP POLICY IF EXISTS "Superadmins can manage all profiles" ON profiles;
DROP POLICY IF EXISTS "Users can view profiles in their tenant" ON profiles;

-- 3. Create fixed non-recursive policies
CREATE POLICY "Profiles are viewable by users in the same tenant"
ON profiles FOR SELECT
USING (
  auth.uid() = id -- Can always view own profile
  OR 
  (auth.jwt() ->> 'role' = 'superadmin') -- Option A: check JWT (requires sync)
  OR
  (SELECT (public.get_auth_user_data()->>'role') = 'superadmin') -- Option B: helper function
  OR
  (tenant_id = (SELECT (public.get_auth_user_data()->>'tenant_id')::uuid))
);

CREATE POLICY "Superadmins can manage all profiles"
ON profiles FOR ALL
USING (
  (SELECT (public.get_auth_user_data()->>'role') = 'superadmin')
);

-- Also update the generic tenant isolation policies for other tables to use this helper 
-- if they were causing issues, but usually recursion only happens on the table being queried.
