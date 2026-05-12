import Link from 'next/link';
import { AlertTriangle, Fuel, Route, Wrench } from 'lucide-react';

import { formatCurrency, formatMetric } from '@/lib/operations';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function OperationsSnapshot({
  activeTripsCount,
  fuelSpendThisMonth,
  generatorUptimePercentage,
  maintenanceDueCount,
  showFuel,
  showMaintenance,
  showTransport,
  tenantSlug,
}: {
  activeTripsCount: number;
  fuelSpendThisMonth: number;
  generatorUptimePercentage: number;
  maintenanceDueCount: number;
  showFuel: boolean;
  showMaintenance: boolean;
  showTransport: boolean;
  tenantSlug: string;
}) {
  const cards = [
    showMaintenance
      ? {
      href: `/${tenantSlug}/maintenance`,
      icon: <AlertTriangle className="h-5 w-5 text-amber-700" />,
      label: 'Assets due for service',
      value: String(maintenanceDueCount),
      helper: 'Within the next 7 days',
        }
      : null,
    showFuel
      ? {
      href: `/${tenantSlug}/fuel`,
      icon: <Fuel className="h-5 w-5 text-blue-700" />,
      label: 'Fuel spend this month',
      value: formatCurrency(fuelSpendThisMonth),
      helper: 'Generator and fleet purchases',
        }
      : null,
    showFuel
      ? {
      href: `/${tenantSlug}/fuel`,
      icon: <Wrench className="h-5 w-5 text-emerald-700" />,
      label: 'Generator uptime %',
      value: `${formatMetric(generatorUptimePercentage, 1)}%`,
      helper: 'Runtime vs available hours this month',
        }
      : null,
    showTransport
      ? {
      href: `/${tenantSlug}/transport`,
      icon: <Route className="h-5 w-5 text-violet-700" />,
      label: 'Active trips',
      value: String(activeTripsCount),
      helper: 'Vehicles currently in transit',
        }
      : null,
  ].filter(Boolean) as Array<{
    href: string;
    icon: React.ReactNode;
    label: string;
    value: string;
    helper: string;
  }>;

  if (!cards.length) {
    return null;
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Operations snapshot</h2>
        <p className="text-sm text-muted-foreground">
          Maintenance, utilities, and fleet health at a glance.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <Link href={card.href} key={card.label}>
            <Card className="h-full transition-colors hover:bg-muted/30">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{card.label}</CardTitle>
                {card.icon}
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{card.value}</div>
                <CardDescription className="mt-1">{card.helper}</CardDescription>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}
