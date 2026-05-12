import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const email = searchParams.get('email');
  const password = searchParams.get('password');
  const secret = searchParams.get('secret');

  // Basic protection - you should change this or delete the file after use
  if (secret !== 'factorymind-init-2024') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password required' }, { status: 400 });
  }

  // Use the service role key to bypass RLS and create a superadmin
  // The user needs to add SUPABASE_SERVICE_ROLE_KEY to .env
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  );

  try {
    // 1. Create user in Auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { role: 'superadmin', full_name: 'Platform Admin' }
    });

    if (authError) throw authError;

    // 2. The trigger should have created the profile, but we'll upsert just in case 
    // and explicitly set the role to superadmin (bypassing any trigger defaults)
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .upsert({
        id: authData.user.id,
        email,
        role: 'superadmin',
        full_name: 'Platform Admin',
        is_active: true
      });

    if (profileError) throw profileError;

    return NextResponse.json({ 
      success: true, 
      message: 'Superadmin created successfully',
      user: { id: authData.user.id, email }
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to create superadmin.',
      },
      { status: 500 }
    );
  }
}
