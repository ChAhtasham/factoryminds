import Link from 'next/link';
import { ArrowLeft, MapPin, PackageSearch } from 'lucide-react';
import { redirect } from 'next/navigation';

import {
  AssetFormSheet,
  MaintenanceLogSheet,
  MaintenanceTimeline,
  ScheduleServiceSheet,
} from '@/components/operations/maintenance';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getAssetStatusMeta, isMaintenanceModuleEnabled } from '@/lib/operations';
import { createClient } from '@/lib/supabase';
import { getTenantBySlug } from '@/lib/tenant';

type AssetDetailPageProps = {
  params: Promise<{ tenantSlug: string; assetId: string }>;
};

export default async function AssetDetailPage({ params }: AssetDetailPageProps) {
  const supabase = await createClient();
  const { assetId, tenantSlug } = await params;
  const tenant = await getTenantBySlug(tenantSlug);

  if (!tenant) {
    return <div>Tenant not found</div>;
  }

  if (!isMaintenanceModuleEnabled(tenant)) {
    redirect(`/${tenantSlug}/dashboard`);
  }

  const [{ data: asset, error: assetError }, { data: logs, error: logsError }] =
    await Promise.all([
      supabase
        .from('assets')
        .select('*')
        .eq('tenant_id', tenant.id)
        .eq('id', assetId)
        .single(),
      supabase
        .from('maintenance_logs')
        .select('id, type, description, performed_by, cost, invoice_url, notes, logged_at')
        .eq('tenant_id', tenant.id)
        .eq('asset_id', assetId)
        .order('logged_at', { ascending: false }),
    ]);

  if (assetError || !asset || logsError) {
    return <div>Asset not found.</div>;
  }

  const statusMeta = getAssetStatusMeta(asset);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="space-y-3">
          <Button asChild className="w-fit" size="sm" variant="ghost">
            <Link href={`/${tenantSlug}/maintenance`}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to maintenance
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-3">
            <Badge className={statusMeta.className}>{statusMeta.label}</Badge>
            <Badge variant="outline" className="capitalize">
              {asset.category}
            </Badge>
          </div>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{asset.name}</h1>
            <p className="text-sm text-muted-foreground">
              Service history, documentation, and next scheduled maintenance.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <AssetFormSheet asset={asset} tenantSlug={tenantSlug} />
          <ScheduleServiceSheet
            assetId={asset.id}
            currentDueDate={asset.next_service_due}
            tenantSlug={tenantSlug}
          />
          <MaintenanceLogSheet assetId={asset.id} tenantSlug={tenantSlug} />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Serial number</CardDescription>
            <CardTitle className="text-lg">{asset.serial_number || 'Not set'}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Purchase date</CardDescription>
            <CardTitle className="text-lg">{asset.purchase_date || 'Unknown'}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Location</CardDescription>
            <CardTitle className="text-lg flex items-center gap-2">
              <MapPin className="h-4 w-4 text-muted-foreground" />
              {asset.location || 'Not set'}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Next service due</CardDescription>
            <CardTitle className="text-lg">{asset.next_service_due || 'Not scheduled'}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Maintenance history timeline</CardTitle>
          <CardDescription>
            Each event below includes the work type, description, technician, cost,
            invoice evidence, and logged date.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {logs && logs.length ? (
            <MaintenanceTimeline entries={logs} />
          ) : (
            <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed bg-muted/20 text-center text-muted-foreground">
              <PackageSearch className="h-6 w-6" />
              <div>
                <p className="font-medium">No maintenance history yet</p>
                <p className="text-sm">
                  Log the first maintenance event to start the timeline.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
