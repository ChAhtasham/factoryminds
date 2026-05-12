import { addDays, format } from 'date-fns';
import Link from 'next/link';
import { ArrowRight, Wrench } from 'lucide-react';
import { redirect } from 'next/navigation';

import {
  AssetCategoryFilter,
  AssetFormSheet,
  MaintenanceAlertCards,
  MaintenanceDigestButton,
} from '@/components/operations/maintenance';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getAssetStatusMeta, isMaintenanceModuleEnabled } from '@/lib/operations';
import { createClient } from '@/lib/supabase';
import { getTenantBySlug } from '@/lib/tenant';
import type { Asset } from '@/types';

type MaintenancePageProps = {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<{ category?: string }>;
};

type AssetRow = {
  id: string;
  name: string;
  category: string;
  location: string | null;
  last_serviced: string | null;
  next_service_due: string | null;
  status: Asset['status'];
};

export default async function MaintenancePage({
  params,
  searchParams,
}: MaintenancePageProps) {
  const supabase = await createClient();
  const { tenantSlug } = await params;
  const resolvedSearchParams = await searchParams;
  const selectedCategory = resolvedSearchParams.category || 'all';
  const tenant = await getTenantBySlug(tenantSlug);

  if (!tenant) {
    return <div>Tenant not found</div>;
  }

  if (!isMaintenanceModuleEnabled(tenant)) {
    redirect(`/${tenantSlug}/dashboard`);
  }

  const nextWeek = format(addDays(new Date(), 7), 'yyyy-MM-dd');

  let assetsQuery = supabase
    .from('assets')
    .select('id, name, category, location, last_serviced, next_service_due, status')
    .eq('tenant_id', tenant.id)
    .order('next_service_due', { ascending: true, nullsFirst: false });

  if (selectedCategory !== 'all') {
    assetsQuery = assetsQuery.eq('category', selectedCategory);
  }

  const [{ data: assets, error: assetsError }, { data: alerts, error: alertsError }] =
    await Promise.all([
      assetsQuery,
      supabase
        .from('assets')
        .select('id, name, category, location, next_service_due, status')
        .eq('tenant_id', tenant.id)
        .neq('status', 'decommissioned')
        .not('next_service_due', 'is', null)
        .lte('next_service_due', nextWeek)
        .order('next_service_due', { ascending: true }),
    ]);

  if (assetsError || alertsError) {
    return <div>Failed to load maintenance data.</div>;
  }

  const dueAlerts = (alerts ?? []) as AssetRow[];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="space-y-2">
          <Badge
            variant="outline"
            className="border-amber-200 bg-amber-50 text-amber-800"
          >
            Operations · Maintenance
          </Badge>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Asset maintenance</h1>
            <p className="text-sm text-muted-foreground">
              Track service schedules, repair history, and upcoming maintenance work for {tenant.name}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <MaintenanceDigestButton tenantSlug={tenantSlug} />
          <AssetFormSheet tenantSlug={tenantSlug} />
        </div>
      </div>

      <MaintenanceAlertCards alerts={dueAlerts} tenantSlug={tenantSlug} />

      <Card className="border-dashed">
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <AssetCategoryFilter />
            <Badge variant="secondary" className="h-9 rounded-md px-3 font-normal">
              {assets?.length ?? 0} assets
            </Badge>
          </div>
        </CardHeader>
      </Card>

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead>Asset name</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Last serviced</TableHead>
                <TableHead>Next service due</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {((assets ?? []) as AssetRow[]).map((asset) => {
                const statusMeta = getAssetStatusMeta(asset);

                return (
                  <TableRow key={asset.id}>
                    <TableCell>
                      <div className="space-y-1">
                        <p className="font-medium">{asset.name}</p>
                        <p className="text-xs text-muted-foreground">
                          Service record maintained in timeline history
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="capitalize">{asset.category}</TableCell>
                    <TableCell>{asset.location || 'Not set'}</TableCell>
                    <TableCell>
                      {asset.last_serviced
                        ? format(new Date(asset.last_serviced), 'MMM d, yyyy')
                        : 'Never'}
                    </TableCell>
                    <TableCell>
                      {asset.next_service_due
                        ? format(new Date(asset.next_service_due), 'MMM d, yyyy')
                        : 'Not scheduled'}
                    </TableCell>
                    <TableCell>
                      <Badge className={statusMeta.className}>{statusMeta.label}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/${tenantSlug}/maintenance/assets/${asset.id}`}>
                          View detail
                          <ArrowRight className="ml-2 h-4 w-4" />
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}

              {(!assets || assets.length === 0) && (
                <TableRow>
                  <TableCell
                    className="h-32 text-center text-muted-foreground"
                    colSpan={7}
                  >
                    <div className="flex flex-col items-center gap-2">
                      <Wrench className="h-5 w-5" />
                      <span>No assets matched the selected category.</span>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
