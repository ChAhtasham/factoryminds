'use server';

import { Buffer } from 'node:buffer';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import {
  ASSET_CATEGORY_OPTIONS,
  ASSET_STATUS_OPTIONS,
  MAINTENANCE_TYPE_OPTIONS,
  OPERATIONS_STORAGE_BUCKET,
  VEHICLE_STATUS_OPTIONS,
  VEHICLE_TYPE_OPTIONS,
} from '@/lib/operations';
import { resend } from '@/lib/resend';
import { createAdminClient } from '@/lib/supabase-admin';
import { createClient } from '@/lib/supabase';

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const assetSchema = z.object({
  tenantSlug: z.string().min(1),
  assetId: z.string().uuid().nullish(),
  name: z.string().trim().min(2).max(160),
  category: z.enum(ASSET_CATEGORY_OPTIONS),
  serialNumber: z.string().trim().max(160).nullish(),
  location: z.string().trim().max(160).nullish(),
  purchaseDate: isoDateSchema.nullish(),
  lastServiced: isoDateSchema.nullish(),
  nextServiceDue: isoDateSchema.nullish(),
  status: z.enum(ASSET_STATUS_OPTIONS),
  notes: z.string().trim().max(2000).nullish(),
});

const maintenanceLogSchema = z.object({
  tenantSlug: z.string().min(1),
  assetId: z.string().uuid(),
  type: z.enum(MAINTENANCE_TYPE_OPTIONS),
  description: z.string().trim().min(3).max(4000),
  performedBy: z.string().trim().min(2).max(160),
  cost: z.number().min(0).nullish(),
  loggedAt: isoDateSchema,
  notes: z.string().trim().max(2000).nullish(),
});

const scheduleServiceSchema = z.object({
  tenantSlug: z.string().min(1),
  assetId: z.string().uuid(),
  nextServiceDue: isoDateSchema,
});

const fuelPurchaseSchema = z.object({
  tenantSlug: z.string().min(1),
  assetId: z.string().uuid(),
  liters: z.number().positive(),
  costPerLiter: z.number().min(0),
  supplier: z.string().trim().max(160).nullish(),
  invoiceNumber: z.string().trim().max(120).nullish(),
  loggedAt: isoDateSchema,
});

const generatorRunSchema = z.object({
  tenantSlug: z.string().min(1),
  assetId: z.string().uuid(),
  date: isoDateSchema,
  runtimeHours: z.number().min(0),
  unitsGenerated: z.number().min(0),
  fuelConsumed: z.number().min(0),
  notes: z.string().trim().max(2000).nullish(),
});

const vehicleSchema = z.object({
  tenantSlug: z.string().min(1),
  vehicleId: z.string().uuid().nullish(),
  name: z.string().trim().min(2).max(160),
  registrationNumber: z.string().trim().min(2).max(80),
  type: z.enum(VEHICLE_TYPE_OPTIONS),
  driverId: z.string().uuid().nullish(),
  status: z.enum(VEHICLE_STATUS_OPTIONS).default('available'),
});

const transportTripSchema = z.object({
  tenantSlug: z.string().min(1),
  vehicleId: z.string().uuid(),
  purpose: z.string().trim().min(3).max(300),
  fromLocation: z.string().trim().min(2).max(160),
  toLocation: z.string().trim().min(2).max(160),
  departureAt: z.string().min(1),
  returnAt: z.string().min(1).nullish(),
  kmDriven: z.number().min(0),
  fuelUsed: z.number().min(0),
  driverId: z.string().uuid().nullish(),
});

const digestSchema = z.object({
  tenantSlug: z.string().min(1),
});

type ActionResult =
  | { success: true; id?: string; warning?: string | null }
  | { success: false; error: string };

export async function upsertAsset(
  rawInput: z.infer<typeof assetSchema>
): Promise<ActionResult> {
  const input = assetSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid asset payload.' };
  }

  const supabase = await createClient();
  const tenant = await requireTenant(supabase, input.data.tenantSlug);

  if (!tenant.success) {
    return tenant;
  }

  const payload = {
    tenant_id: tenant.tenant.id,
    name: input.data.name,
    category: input.data.category,
    serial_number: normalizeNullableString(input.data.serialNumber),
    location: normalizeNullableString(input.data.location),
    purchase_date: input.data.purchaseDate ?? null,
    last_serviced: input.data.lastServiced ?? null,
    next_service_due: input.data.nextServiceDue ?? null,
    status: input.data.status,
    notes: normalizeNullableString(input.data.notes),
  };

  if (input.data.assetId) {
    const { data, error } = await supabase
      .from('assets')
      .update(payload)
      .eq('id', input.data.assetId)
      .eq('tenant_id', tenant.tenant.id)
      .select('id')
      .single();

    if (error || !data) {
      return { success: false, error: error?.message ?? 'Failed to update asset.' };
    }

    revalidateOperationsViews(input.data.tenantSlug, data.id);
    return { success: true, id: data.id };
  }

  const { data, error } = await supabase
    .from('assets')
    .insert(payload)
    .select('id')
    .single();

  if (error || !data) {
    return { success: false, error: error?.message ?? 'Failed to create asset.' };
  }

  revalidateOperationsViews(input.data.tenantSlug, data.id);
  return { success: true, id: data.id };
}

export async function logMaintenance(formData: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const tenantSlug = String(formData.get('tenantSlug') ?? '');
  const costValue = formData.get('cost');

  const input = maintenanceLogSchema.safeParse({
    tenantSlug,
    assetId: formData.get('assetId'),
    type: formData.get('type'),
    description: formData.get('description'),
    performedBy: formData.get('performedBy'),
    cost:
      typeof costValue === 'string' && costValue.length
        ? Number(costValue)
        : null,
    loggedAt: formData.get('loggedAt'),
    notes: formData.get('notes'),
  });

  if (!input.success) {
    return { success: false, error: 'Invalid maintenance payload.' };
  }

  const tenant = await requireTenant(supabase, input.data.tenantSlug);

  if (!tenant.success) {
    return tenant;
  }

  const invoiceFile = getUploadedFile(formData.get('invoice'));
  let invoiceUrl: string | null = null;

  try {
    invoiceUrl = invoiceFile
      ? await uploadOperationsDocument({
          file: invoiceFile,
          folder: 'maintenance',
          tenantId: tenant.tenant.id,
        })
      : null;
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : 'Unable to upload the maintenance invoice.',
    };
  }

  const loggedAtIso = `${input.data.loggedAt}T12:00:00.000Z`;

  const { data, error } = await supabase
    .from('maintenance_logs')
    .insert({
      tenant_id: tenant.tenant.id,
      asset_id: input.data.assetId,
      type: input.data.type,
      description: input.data.description,
      performed_by: input.data.performedBy,
      cost: input.data.cost ?? null,
      invoice_url: invoiceUrl,
      notes: normalizeNullableString(input.data.notes),
      logged_at: loggedAtIso,
    })
    .select('id')
    .single();

  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? 'Failed to save maintenance log.',
    };
  }

  const { data: asset } = await supabase
    .from('assets')
    .select('id, status')
    .eq('id', input.data.assetId)
    .eq('tenant_id', tenant.tenant.id)
    .single();

  await supabase
    .from('assets')
    .update({
      last_serviced: input.data.loggedAt,
      status: asset?.status === 'decommissioned' ? 'decommissioned' : 'operational',
    })
    .eq('id', input.data.assetId)
    .eq('tenant_id', tenant.tenant.id);

  revalidateOperationsViews(input.data.tenantSlug, input.data.assetId);
  return { success: true, id: data.id };
}

export async function scheduleNextService(
  rawInput: z.infer<typeof scheduleServiceSchema>
): Promise<ActionResult> {
  const input = scheduleServiceSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid service schedule payload.' };
  }

  const supabase = await createClient();
  const tenant = await requireTenant(supabase, input.data.tenantSlug);

  if (!tenant.success) {
    return tenant;
  }

  const { data: asset, error: assetError } = await supabase
    .from('assets')
    .select('id, name, next_service_due, status')
    .eq('id', input.data.assetId)
    .eq('tenant_id', tenant.tenant.id)
    .single();

  if (assetError || !asset) {
    return { success: false, error: 'Asset not found.' };
  }

  const { error } = await supabase
    .from('assets')
    .update({
      next_service_due: input.data.nextServiceDue,
      status: asset.status === 'decommissioned' ? 'decommissioned' : 'operational',
    })
    .eq('id', asset.id)
    .eq('tenant_id', tenant.tenant.id);

  if (error) {
    return { success: false, error: error.message };
  }

  const warning = await sendServiceScheduleEmail({
    assetName: asset.name,
    nextServiceDue: input.data.nextServiceDue,
    supabase,
    tenantId: tenant.tenant.id,
    tenantName: tenant.tenant.name,
  });

  revalidateOperationsViews(input.data.tenantSlug, asset.id);
  return { success: true, id: asset.id, warning };
}

export async function sendMaintenanceDigest(
  rawInput: z.infer<typeof digestSchema>
): Promise<ActionResult> {
  const input = digestSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid digest request.' };
  }

  const supabase = await createClient();
  const tenant = await requireTenant(supabase, input.data.tenantSlug);

  if (!tenant.success) {
    return tenant;
  }

  const warning = await sendMaintenanceDigestEmail({
    supabase,
    tenantId: tenant.tenant.id,
    tenantName: tenant.tenant.name,
  });

  revalidateOperationsViews(input.data.tenantSlug);
  return { success: true, warning };
}

export async function logFuelPurchase(formData: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const tenantSlug = String(formData.get('tenantSlug') ?? '');
  const litersValue = formData.get('liters');
  const costPerLiterValue = formData.get('costPerLiter');

  const input = fuelPurchaseSchema.safeParse({
    tenantSlug,
    assetId: formData.get('assetId'),
    liters:
      typeof litersValue === 'string' && litersValue.length
        ? Number(litersValue)
        : NaN,
    costPerLiter:
      typeof costPerLiterValue === 'string' && costPerLiterValue.length
        ? Number(costPerLiterValue)
        : NaN,
    supplier: formData.get('supplier'),
    invoiceNumber: formData.get('invoiceNumber'),
    loggedAt: formData.get('loggedAt'),
  });

  if (!input.success) {
    return { success: false, error: 'Invalid fuel log payload.' };
  }

  const { user, tenant } = await requireTenantUserContext(supabase, input.data.tenantSlug);

  if (!user || !tenant) {
    return { success: false, error: 'Unauthorized.' };
  }

  const invoiceFile = getUploadedFile(formData.get('invoice'));
  let invoiceUrl: string | null = null;

  try {
    invoiceUrl = invoiceFile
      ? await uploadOperationsDocument({
          file: invoiceFile,
          folder: 'fuel',
          tenantId: tenant.id,
        })
      : null;
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : 'Unable to upload the fuel invoice.',
    };
  }

  const totalCost = input.data.liters * input.data.costPerLiter;

  const { data, error } = await supabase
    .from('fuel_logs')
    .insert({
      tenant_id: tenant.id,
      asset_id: input.data.assetId,
      liters: input.data.liters,
      cost_per_liter: input.data.costPerLiter,
      total_cost: totalCost,
      supplier: normalizeNullableString(input.data.supplier),
      invoice_number: normalizeNullableString(input.data.invoiceNumber),
      invoice_url: invoiceUrl,
      logged_by: user.id,
      logged_at: `${input.data.loggedAt}T12:00:00.000Z`,
    })
    .select('id')
    .single();

  if (error || !data) {
    return { success: false, error: error?.message ?? 'Failed to save fuel log.' };
  }

  revalidateFuelViews(input.data.tenantSlug);
  return { success: true, id: data.id };
}

export async function logGeneratorRun(
  rawInput: z.infer<typeof generatorRunSchema>
): Promise<ActionResult> {
  const input = generatorRunSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid generator log payload.' };
  }

  const supabase = await createClient();
  const tenant = await requireTenant(supabase, input.data.tenantSlug);

  if (!tenant.success) {
    return tenant;
  }

  const { data, error } = await supabase
    .from('generator_logs')
    .insert({
      tenant_id: tenant.tenant.id,
      asset_id: input.data.assetId,
      date: input.data.date,
      runtime_hours: input.data.runtimeHours,
      units_generated: input.data.unitsGenerated,
      fuel_consumed: input.data.fuelConsumed,
      notes: normalizeNullableString(input.data.notes),
    })
    .select('id')
    .single();

  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? 'Failed to save generator performance.',
    };
  }

  revalidateFuelViews(input.data.tenantSlug);
  return { success: true, id: data.id };
}

export async function upsertVehicle(
  rawInput: z.infer<typeof vehicleSchema>
): Promise<ActionResult> {
  const input = vehicleSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid vehicle payload.' };
  }

  const supabase = await createClient();
  const tenant = await requireTenant(supabase, input.data.tenantSlug);

  if (!tenant.success) {
    return tenant;
  }

  let assetId: string | null = null;

  if (input.data.vehicleId) {
    const { data: existingVehicle } = await supabase
      .from('vehicles')
      .select('asset_id')
      .eq('id', input.data.vehicleId)
      .eq('tenant_id', tenant.tenant.id)
      .single();

    assetId = existingVehicle?.asset_id ?? null;
  }

  if (assetId) {
    await supabase
      .from('assets')
      .update({
        name: input.data.name,
        category: 'vehicle',
        serial_number: input.data.registrationNumber,
        status:
          input.data.status === 'maintenance'
            ? 'under_repair'
            : input.data.status === 'decommissioned'
              ? 'decommissioned'
              : 'operational',
      })
      .eq('id', assetId)
      .eq('tenant_id', tenant.tenant.id);
  } else {
    const { data: asset, error: assetError } = await supabase
      .from('assets')
      .insert({
        tenant_id: tenant.tenant.id,
        name: input.data.name,
        category: 'vehicle',
        serial_number: input.data.registrationNumber,
        status:
          input.data.status === 'maintenance'
            ? 'under_repair'
            : input.data.status === 'decommissioned'
              ? 'decommissioned'
              : 'operational',
      })
      .select('id')
      .single();

    if (assetError || !asset) {
      return {
        success: false,
        error: assetError?.message ?? 'Failed to create the linked vehicle asset.',
      };
    }

    assetId = asset.id;
  }

  const payload = {
    tenant_id: tenant.tenant.id,
    asset_id: assetId,
    name: input.data.name,
    registration_number: input.data.registrationNumber,
    type: input.data.type,
    driver_id: input.data.driverId ?? null,
    status: input.data.status,
  };

  if (input.data.vehicleId) {
    const { data, error } = await supabase
      .from('vehicles')
      .update(payload)
      .eq('id', input.data.vehicleId)
      .eq('tenant_id', tenant.tenant.id)
      .select('id')
      .single();

    if (error || !data) {
      return { success: false, error: error?.message ?? 'Failed to update vehicle.' };
    }

    revalidateTransportViews(input.data.tenantSlug);
    revalidateMaintenanceViews(input.data.tenantSlug, assetId ?? undefined);
    revalidateFuelViews(input.data.tenantSlug);
    return { success: true, id: data.id };
  }

  const { data, error } = await supabase
    .from('vehicles')
    .insert(payload)
    .select('id')
    .single();

  if (error || !data) {
    return { success: false, error: error?.message ?? 'Failed to create vehicle.' };
  }

  revalidateTransportViews(input.data.tenantSlug);
  revalidateMaintenanceViews(input.data.tenantSlug, assetId ?? undefined);
  revalidateFuelViews(input.data.tenantSlug);
  return { success: true, id: data.id };
}

export async function logTransportTrip(
  rawInput: z.infer<typeof transportTripSchema>
): Promise<ActionResult> {
  const input = transportTripSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid trip payload.' };
  }

  const supabase = await createClient();
  const tenant = await requireTenant(supabase, input.data.tenantSlug);

  if (!tenant.success) {
    return tenant;
  }

  const { data: vehicle, error: vehicleError } = await supabase
    .from('vehicles')
    .select('id, asset_id, driver_id')
    .eq('id', input.data.vehicleId)
    .eq('tenant_id', tenant.tenant.id)
    .single();

  if (vehicleError || !vehicle) {
    return { success: false, error: 'Vehicle not found.' };
  }

  const fuelCost = await resolveTripFuelCost({
    assetId: vehicle.asset_id,
    fuelUsed: input.data.fuelUsed,
    supabase,
    tenantId: tenant.tenant.id,
  });

  const departureAt = toIsoDateTime(input.data.departureAt);
  const returnAt = input.data.returnAt ? toIsoDateTime(input.data.returnAt) : null;

  const { data, error } = await supabase
    .from('transport_logs')
    .insert({
      tenant_id: tenant.tenant.id,
      vehicle_id: input.data.vehicleId,
      purpose: input.data.purpose,
      from_location: input.data.fromLocation,
      to_location: input.data.toLocation,
      departure_at: departureAt,
      return_at: returnAt,
      km_driven: input.data.kmDriven,
      fuel_used: input.data.fuelUsed,
      fuel_cost: fuelCost,
      driver_id: input.data.driverId ?? vehicle.driver_id ?? null,
    })
    .select('id')
    .single();

  if (error || !data) {
    return { success: false, error: error?.message ?? 'Failed to log trip.' };
  }

  const nextVehicleStatus = returnAt ? 'available' : 'in_transit';

  await supabase
    .from('vehicles')
    .update({ status: nextVehicleStatus })
    .eq('id', vehicle.id)
    .eq('tenant_id', tenant.tenant.id);

  revalidateTransportViews(input.data.tenantSlug);
  return { success: true, id: data.id };
}

async function uploadOperationsDocument({
  file,
  folder,
  tenantId,
}: {
  file: File;
  folder: string;
  tenantId: string;
}) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is required for document uploads.'
    );
  }

  const admin = createAdminClient();
  const extension = getFileExtension(file.name);
  const path = `${tenantId}/${folder}/${crypto.randomUUID()}${extension}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error } = await admin.storage
    .from(OPERATIONS_STORAGE_BUCKET)
    .upload(path, buffer, {
      cacheControl: '3600',
      contentType: file.type || 'application/octet-stream',
      upsert: false,
    });

  if (error) {
    throw new Error(error.message);
  }

  const { data } = admin.storage
    .from(OPERATIONS_STORAGE_BUCKET)
    .getPublicUrl(path);

  return data.publicUrl;
}

async function sendServiceScheduleEmail({
  assetName,
  nextServiceDue,
  supabase,
  tenantId,
  tenantName,
}: {
  assetName: string;
  nextServiceDue: string;
  supabase: Awaited<ReturnType<typeof createClient>>;
  tenantId: string;
  tenantName: string;
}) {
  if (!process.env.RESEND_API_KEY) {
    return 'Service date saved, but RESEND_API_KEY is not configured.';
  }

  const recipients = await getOwnerEmails(supabase, tenantId);

  if (!recipients.length) {
    return 'Service date saved, but no owner email recipients were found.';
  }

  try {
    await resend.emails.send({
      from:
        process.env.RESEND_FROM_EMAIL || 'FactoryMind <onboarding@resend.dev>',
      to: recipients,
      subject: `Service scheduled for ${assetName}`,
      text: [
        `A maintenance service date was scheduled in ${tenantName}.`,
        `Asset: ${assetName}`,
        `Next service due: ${nextServiceDue}`,
      ].join('\n'),
    });
  } catch (error) {
    return error instanceof Error
      ? `Service date saved, but email delivery failed: ${error.message}`
      : 'Service date saved, but email delivery failed.';
  }

  return null;
}

async function sendMaintenanceDigestEmail({
  supabase,
  tenantId,
  tenantName,
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  tenantId: string;
  tenantName: string;
}) {
  if (!process.env.RESEND_API_KEY) {
    return 'Digest skipped because RESEND_API_KEY is not configured.';
  }

  const recipients = await getOwnerEmails(supabase, tenantId);

  if (!recipients.length) {
    return 'Digest skipped because no owner email recipients were found.';
  }

  const today = new Date().toISOString().slice(0, 10);
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);

  const { data: dueAssets } = await supabase
    .from('assets')
    .select('name, category, location, next_service_due')
    .eq('tenant_id', tenantId)
    .not('next_service_due', 'is', null)
    .gte('next_service_due', today)
    .lte('next_service_due', nextWeek.toISOString().slice(0, 10))
    .order('next_service_due');

  if (!dueAssets?.length) {
    return 'No upcoming service reminders were due for the weekly digest.';
  }

  try {
    await resend.emails.send({
      from:
        process.env.RESEND_FROM_EMAIL || 'FactoryMind <onboarding@resend.dev>',
      to: recipients,
      subject: `${tenantName} maintenance digest`,
      text: [
        `Upcoming maintenance items for ${tenantName}:`,
        ...dueAssets.map((asset) => {
          return `- ${asset.name} (${asset.category}) · ${
            asset.location || 'No location'
          } · due ${asset.next_service_due}`;
        }),
      ].join('\n'),
    });
  } catch (error) {
    return error instanceof Error
      ? `Digest delivery failed: ${error.message}`
      : 'Digest delivery failed.';
  }

  return null;
}

async function getOwnerEmails(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenantId: string
) {
  const { data } = await supabase
    .from('profiles')
    .select('email')
    .eq('tenant_id', tenantId)
    .eq('role', 'owner')
    .eq('is_active', true);

  return (data ?? [])
    .map((profile) => profile.email)
    .filter((email): email is string => Boolean(email));
}

async function resolveTripFuelCost({
  assetId,
  fuelUsed,
  supabase,
  tenantId,
}: {
  assetId: string | null;
  fuelUsed: number;
  supabase: Awaited<ReturnType<typeof createClient>>;
  tenantId: string;
}) {
  if (!assetId || !fuelUsed) {
    return 0;
  }

  const { data } = await supabase
    .from('fuel_logs')
    .select('cost_per_liter')
    .eq('tenant_id', tenantId)
    .eq('asset_id', assetId)
    .not('cost_per_liter', 'is', null)
    .order('logged_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return Number(data?.cost_per_liter ?? 0) * fuelUsed;
}

async function requireTenant(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenantSlug: string
): Promise<
  | { success: true; tenant: { id: string; name: string } }
  | { success: false; error: string }
> {
  const { data: authData } = await supabase.auth.getUser();

  if (!authData.user) {
    return { success: false, error: 'Unauthorized.' };
  }

  const { data: tenant, error } = await supabase
    .from('tenants')
    .select('id, name')
    .eq('slug', tenantSlug)
    .single();

  if (error || !tenant) {
    return { success: false, error: 'Tenant not found.' };
  }

  return { success: true, tenant };
}

async function requireTenantUserContext(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenantSlug: string
) {
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;

  if (!user) {
    return { user: null, tenant: null };
  }

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, name')
    .eq('slug', tenantSlug)
    .single();

  return { user, tenant };
}

function getUploadedFile(value: FormDataEntryValue | null) {
  if (typeof File === 'undefined' || !(value instanceof File) || !value.size) {
    return null;
  }

  return value;
}

function getFileExtension(fileName: string) {
  const extension = fileName.split('.').pop();
  return extension ? `.${extension.toLowerCase()}` : '';
}

function normalizeNullableString(value: FormDataEntryValue | string | null | undefined) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();
  return normalized.length ? normalized : null;
}

function toIsoDateTime(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid date-time value.');
  }

  return date.toISOString();
}

function revalidateMaintenanceViews(tenantSlug: string, assetId?: string) {
  revalidatePath(`/${tenantSlug}/maintenance`);
  if (assetId) {
    revalidatePath(`/${tenantSlug}/maintenance/assets/${assetId}`);
  }
  revalidatePath(`/${tenantSlug}/dashboard`);
}

function revalidateFuelViews(tenantSlug: string) {
  revalidatePath(`/${tenantSlug}/fuel`);
  revalidatePath(`/${tenantSlug}/dashboard`);
}

function revalidateTransportViews(tenantSlug: string) {
  revalidatePath(`/${tenantSlug}/transport`);
  revalidatePath(`/${tenantSlug}/dashboard`);
}

function revalidateOperationsViews(tenantSlug: string, assetId?: string) {
  revalidateMaintenanceViews(tenantSlug, assetId);
  revalidateFuelViews(tenantSlug);
  revalidateTransportViews(tenantSlug);
}
