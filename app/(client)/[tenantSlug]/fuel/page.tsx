import { format, startOfMonth, subDays, subMonths } from 'date-fns';
import { redirect } from 'next/navigation';
import { Fuel } from 'lucide-react';

import {
  FuelPurchaseSheet,
  GeneratorRunSheet,
  GeneratorRuntimeChart,
} from '@/components/operations/fuel';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatCurrency, formatMetric, getTrendMeta, isFuelModuleEnabled } from '@/lib/operations';
import { createClient } from '@/lib/supabase';
import { getTenantBySlug } from '@/lib/tenant';

type FuelAssetRow = {
  id: string;
  name: string;
  category: string;
};

type GeneratorLogRow = {
  asset_id: string | null;
  runtime_hours: number | null;
  units_generated: number | null;
  fuel_consumed: number | null;
  date: string;
};

type FuelLogRow = {
  asset_id: string | null;
  liters: number;
  total_cost: number | null;
  cost_per_liter: number | null;
  logged_at: string;
};

export default async function FuelPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const supabase = await createClient();
  const { tenantSlug } = await params;
  const tenant = await getTenantBySlug(tenantSlug);

  if (!tenant) {
    return <div>Tenant not found</div>;
  }

  if (!isFuelModuleEnabled(tenant)) {
    redirect(`/${tenantSlug}/dashboard`);
  }

  const today = new Date();
  const monthStart = startOfMonth(today);
  const previousMonthStart = startOfMonth(subMonths(today, 1));
  const last30DaysStart = subDays(today, 29);

  const [{ data: assets, error: assetsError }, { data: fuelLogs, error: fuelLogsError }, { data: generatorLogs, error: generatorLogsError }] =
    await Promise.all([
      supabase
        .from('assets')
        .select('id, name, category')
        .eq('tenant_id', tenant.id)
        .in('category', ['generator', 'vehicle'])
        .order('name'),
      supabase
        .from('fuel_logs')
        .select('asset_id, liters, total_cost, cost_per_liter, logged_at')
        .eq('tenant_id', tenant.id)
        .gte('logged_at', previousMonthStart.toISOString())
        .lte('logged_at', today.toISOString()),
      supabase
        .from('generator_logs')
        .select('asset_id, runtime_hours, units_generated, fuel_consumed, date')
        .eq('tenant_id', tenant.id)
        .gte('date', format(last30DaysStart, 'yyyy-MM-dd'))
        .lte('date', format(today, 'yyyy-MM-dd'))
        .order('date'),
    ]);

  if (assetsError || fuelLogsError || generatorLogsError) {
    return <div>Failed to load fuel and generator data.</div>;
  }

  const assetList = (assets ?? []) as FuelAssetRow[];
  const generatorAssets = assetList.filter((asset) => asset.category === 'generator');
  const allFuelLogs = (fuelLogs ?? []) as FuelLogRow[];
  const currentMonthFuelLogs = allFuelLogs.filter((log) => new Date(log.logged_at) >= monthStart);
  const previousMonthFuelLogs = allFuelLogs.filter((log) => {
    const loggedAt = new Date(log.logged_at);
    return loggedAt >= previousMonthStart && loggedAt < monthStart;
  });
  const allGeneratorLogs = (generatorLogs ?? []) as GeneratorLogRow[];
  const currentMonthGeneratorLogs = allGeneratorLogs.filter(
    (log) => new Date(`${log.date}T00:00:00`) >= monthStart
  );

  const totalFuelCostThisMonth = currentMonthFuelLogs.reduce(
    (sum, log) => sum + Number(log.total_cost ?? 0),
    0
  );
  const totalLitersThisMonth = currentMonthFuelLogs.reduce(
    (sum, log) => sum + Number(log.liters ?? 0),
    0
  );
  const currentCostPerLiter = totalLitersThisMonth
    ? totalFuelCostThisMonth / totalLitersThisMonth
    : 0;
  const previousFuelCost = previousMonthFuelLogs.reduce(
    (sum, log) => sum + Number(log.total_cost ?? 0),
    0
  );
  const previousFuelLiters = previousMonthFuelLogs.reduce(
    (sum, log) => sum + Number(log.liters ?? 0),
    0
  );
  const previousCostPerLiter = previousFuelLiters
    ? previousFuelCost / previousFuelLiters
    : 0;
  const fuelTrend = getTrendMeta(currentCostPerLiter, previousCostPerLiter);

  const generatorsRunningToday = new Set(
    currentMonthGeneratorLogs
      .filter((log) => log.date === format(today, 'yyyy-MM-dd') && Number(log.runtime_hours ?? 0) > 0)
      .map((log) => log.asset_id)
      .filter(Boolean)
  ).size;

  const generatorFuelCostByAsset = currentMonthFuelLogs.reduce<Record<string, number>>(
    (accumulator, log) => {
      if (log.asset_id) {
        accumulator[log.asset_id] =
          (accumulator[log.asset_id] ?? 0) + Number(log.total_cost ?? 0);
      }
      return accumulator;
    },
    {}
  );

  const generatorStats = generatorAssets.map((asset) => {
    const logsForAsset = currentMonthGeneratorLogs.filter((log) => log.asset_id === asset.id);
    const runtimeHours = logsForAsset.reduce(
      (sum, log) => sum + Number(log.runtime_hours ?? 0),
      0
    );
    const unitsGenerated = logsForAsset.reduce(
      (sum, log) => sum + Number(log.units_generated ?? 0),
      0
    );
    const fuelConsumed = logsForAsset.reduce(
      (sum, log) => sum + Number(log.fuel_consumed ?? 0),
      0
    );
    const efficiency = fuelConsumed ? unitsGenerated / fuelConsumed : 0;
    const fuelCost = generatorFuelCostByAsset[asset.id] ?? 0;
    const costPerUnit = unitsGenerated ? fuelCost / unitsGenerated : 0;

    return {
      assetId: asset.id,
      costPerUnit,
      efficiency,
      fuelConsumed,
      fuelCost,
      name: asset.name,
      runtimeHours,
      unitsGenerated,
    };
  });

  const dailyRuntimeMap = allGeneratorLogs.reduce<Record<string, number>>((accumulator, log) => {
    accumulator[log.date] = (accumulator[log.date] ?? 0) + Number(log.runtime_hours ?? 0);
    return accumulator;
  }, {});

  const runtimeChartPoints = Array.from({ length: 30 }, (_, index) => {
    const date = subDays(today, 29 - index);
    const isoDate = format(date, 'yyyy-MM-dd');
    return {
      date_label: format(date, 'MMM d'),
      runtime_hours: Number(dailyRuntimeMap[isoDate] ?? 0),
    };
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="space-y-2">
          <Badge
            variant="outline"
            className="border-blue-200 bg-blue-50 text-blue-800"
          >
            Operations · Fuel & Generator
          </Badge>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Fuel and generator</h1>
            <p className="text-sm text-muted-foreground">
              Fuel purchasing, generator output, and efficiency oversight for {tenant.name}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <FuelPurchaseSheet assets={assetList} tenantSlug={tenantSlug} />
          <GeneratorRunSheet generators={generatorAssets} tenantSlug={tenantSlug} />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          description="Current calendar month"
          label="Total fuel cost"
          value={formatCurrency(totalFuelCostThisMonth)}
        />
        <MetricCard
          description="Across generators and vehicles"
          label="Total liters"
          value={formatMetric(totalLitersThisMonth)}
        />
        <MetricCard
          description={fuelTrend.label}
          label="Cost per liter"
          value={formatCurrency(currentCostPerLiter)}
        />
        <MetricCard
          description="Unique generators with runtime logged today"
          label="Generators running today"
          value={String(generatorsRunningToday)}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <Card>
          <CardHeader>
            <CardTitle>Daily runtime hours</CardTitle>
            <CardDescription>Last 30 days across all tracked generators.</CardDescription>
          </CardHeader>
          <CardContent>
            <GeneratorRuntimeChart points={runtimeChartPoints} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Fuel ledger context</CardTitle>
            <CardDescription>
              Use fuel purchase logs together with generator runs to monitor cost per unit.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {assetList.slice(0, 5).map((asset) => (
              <div key={asset.id} className="rounded-xl border p-4">
                <p className="font-medium">{asset.name}</p>
                <p className="text-sm text-muted-foreground capitalize">
                  {asset.category}
                </p>
              </div>
            ))}
            {!assetList.length ? (
              <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed bg-muted/20 text-center text-muted-foreground">
                <Fuel className="h-6 w-6" />
                <div>
                  <p className="font-medium">No fuel-tracked assets yet</p>
                  <p className="text-sm">
                    Add a generator or vehicle asset before logging purchases.
                  </p>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Generator performance</CardTitle>
          <CardDescription>
            Runtime, generated units, fuel burn, and cost efficiency for the current month.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead>Generator</TableHead>
                <TableHead>Runtime hours</TableHead>
                <TableHead>Units generated</TableHead>
                <TableHead>Fuel consumed</TableHead>
                <TableHead>Efficiency</TableHead>
                <TableHead>Cost per unit</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {generatorStats.map((generator) => (
                <TableRow key={generator.assetId}>
                  <TableCell className="font-medium">{generator.name}</TableCell>
                  <TableCell>{formatMetric(generator.runtimeHours, 1)} hrs</TableCell>
                  <TableCell>{formatMetric(generator.unitsGenerated, 1)}</TableCell>
                  <TableCell>{formatMetric(generator.fuelConsumed, 1)} L</TableCell>
                  <TableCell>{formatMetric(generator.efficiency, 2)} units/L</TableCell>
                  <TableCell>{formatCurrency(generator.costPerUnit)}</TableCell>
                </TableRow>
              ))}
              {!generatorStats.length ? (
                <TableRow>
                  <TableCell className="h-24 text-center text-muted-foreground" colSpan={6}>
                    No generator performance has been logged this month.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function MetricCard({
  description,
  label,
  value,
}: {
  description: string;
  label: string;
  value: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl">{value}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
  );
}
