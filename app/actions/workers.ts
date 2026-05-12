'use server';

import { createClient } from '@/lib/supabase';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

const workerSchema = z.object({
  tenant_id: z.string().uuid(),
  full_name: z.string().min(2, "Full name is required"),
  employee_id: z.string().min(1, "Employee ID is required"),
  department_id: z.string().uuid().optional().nullable(),
  designation: z.string().optional(),
  cnic: z.string().optional(),
  phone: z.string().optional(),
  date_joined: z.string(),
  employment_type: z.string(),
  status: z.string().default('active'),
  rfid_card_id: z.string().optional().nullable(),
});

export async function upsertWorker(formData: FormData) {
  const supabase = await createClient();
  
  const rawData = Object.fromEntries(formData.entries());
  
  // Basic validation
  const validatedData = workerSchema.parse({
    ...rawData,
    department_id: rawData.department_id || null,
  });

  const { data, error } = await supabase
    .from('workers')
    .upsert({
      ...validatedData,
      id: rawData.id as string || undefined, // Only if editing
    })
    .select()
    .single();

  if (error) {
    console.error('Error upserting worker:', error);
    return { success: false, error: error.message };
  }

  // Revalidate the workers list and detail page
  revalidatePath(`/${rawData.tenantSlug}/workers`);
  if (rawData.id) {
    revalidatePath(`/${rawData.tenantSlug}/workers/${rawData.id}`);
  }

  return { success: true, data };
}

export async function deleteWorker(id: string, tenantSlug: string) {
  const supabase = await createClient();
  
  const { error } = await supabase
    .from('workers')
    .delete()
    .eq('id', id);

  if (error) return { success: false, error: error.message };

  revalidatePath(`/${tenantSlug}/workers`);
  return { success: true };
}
