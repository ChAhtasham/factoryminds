import { format, startOfMonth } from 'date-fns';
import { redirect } from 'next/navigation';
import { BusFront } from 'lucide-react';

import { TransportCostChart, TripLogSheet, VehicleFormSheet } from '@/components/operations/transport';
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
import { formatCurrency, formatShortDate, getVehicleStatusMeta, isTransportModuleEnabled } from '@/lib/operations';
import { createClient } from '@/lib/supabase';
import { getTenantBySlug } from '@/lib/tenant';

type RelationValue<T> = T | T[] | null;

type VehicleRow = {
  id: string;
  asset_id: string | null;
  name: string;
  registration_number: string;
  type: string;
  driver_id: string | null;
  status: string;
  workers: RelationValue<{
    full_name: string | null;
    employee_id: string | null;
  }>;
};

type TransportLogRow = {
  id: string;
  vehicle_id: string | null;
  purpose: string | null;
  from_location: string | null;
  to_location: string | null;
  departure_at: string | null;
  return_at: string | null;
  km_driven: number | null;
  fuel_used: number | null;
  fuel_cost: number | null;
  driver_id: string | null;
  vehicles: RelationValue<{
    name: string | null;
    registration_number: string | null;
  }>;
  workers: RelationValue<{
    full_name: string | null;
    employee_id: string | null;
  }>;
};

type WorkerOption = {
  id: string;
  full_name: string;
  employee_id: string;
};

function takeRelation<T>(value: RelationValue<T>) {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export default async function TransportPage({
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

  if (!isTransportModuleEnabled(tenant)) {
    redirect(`/${tenantSlug}/dashboard`);
  }

  const monthStart = startOfMonth(new Date());

  const [
    { data: workers, error: workersError },
    { data: vehicles, error: vehiclesError },
    { data: tripHistory, error: tripHistoryError },
    { data: monthTrips, error: monthTripsError },
  ] = await Promise.all([
    supabase
      .from('workers')
      .select('id, full_name, employee_id')
      .eq('tenant_id', tenant.id)
      .eq('status', 'active')
      .order('full_name'),
    supabase
      .from('vehicles')
      .select('id, asset_id, name, registration_number, type, driver_id, status, workers(full_name, employee_id)')
      .eq('tenant_id', tenant.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('transport_logs')
      .select('id, vehicle_id, purpose, from_location, to_location, departure_at, return_at, km_driven, fuel_used, fuel_cost, driver_id, vehicles(name, registration_number), workers(full_name, employee_id)')
      .eq('tenant_id', tenant.id)
      .order('departure_at', { ascending: false })
      .limit(50),
    supabase
      .from('transport_logs')
      .select('vehicle_id, fuel_cost, departure_at, vehicles(name)')
      .eq('tenant_id', tenant.id)
      .gte('departure_at', monthStart.toISOString()),
  ]);

  if (workersError || vehiclesError || tripHistoryError || monthTripsError) {
    return <div>Failed to load transport data.</div>;
  }

  const vehicleRows = (vehicles ?? []) as VehicleRow[];
  const historyRows = (tripHistory ?? []) as TransportLogRow[];
  const monthlyCostMap = ((monthTrips ?? []) as Array<{
    vehicle_id: string | null;
    fuel_cost: number | null;
    departure_at: string | null;
    vehicles: RelationValue<{ name: string | null }>;
  }>).reduce<Record<string, { name: string; total: number }>>((accumulator, trip) => {
    if (!trip.vehicle_id) {
      return accumulator;
    }

    const name = takeRelation(trip.vehicles)?.name || 'Unknown vehicle';
    const current = accumulator[trip.vehicle_id] ?? { name, total: 0 };
    current.total += Number(trip.fuel_cost ?? 0);
    accumulator[trip.vehicle_id] = current;
    return accumulator;
  }, {});

  const monthlyCostPoints = Object.values(monthlyCostMap).map((entry) => ({
    vehicle_name: entry.name,
    total_cost: entry.total,
  }));

  const lastTripByVehicle = historyRows.reduce<Record<string, TransportLogRow>>((accumulator, trip) => {
    if (trip.vehicle_id && !accumulator[trip.vehicle_id]) {
      accumulator[trip.vehicle_id] = trip;
    }
    return accumulator;
  }, {});

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="space-y-2">
          <Badge
            variant="outline"
            className="border-violet-200 bg-violet-50 text-violet-800"
          >
            Operations · Transport
          </Badge>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Transport</h1>
            <p className="text-sm text-muted-foreground">
              Dispatch fleet status, trip history, and monthly vehicle operating cost.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <VehicleFormSheet tenantSlug={tenantSlug} workers={(workers ?? []) as WorkerOption[]} />
          <TripLogSheet
            tenantSlug={tenantSlug}
            vehicles={vehicleRows.map((vehicle) => ({
              driver_id: vehicle.driver_id,
              id: vehicle.id,
              name: vehicle.name,
              registration_number: vehicle.registration_number,
            }))}
            workers={(workers ?? []) as WorkerOption[]}
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Fleet list</CardTitle>
          <CardDescription>
            Current fleet inventory, assigned drivers, and latest dispatch state.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead>Vehicle</TableHead>
                <TableHead>Registration</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Assigned driver</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last trip</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {vehicleRows.map((vehicle) => {
                const statusMeta = getVehicleStatusMeta(vehicle.status);
                const driver = takeRelation(vehicle.workers);
                const lastTrip = lastTripByVehicle[vehicle.id];
                return (
                  <TableRow key={vehicle.id}>
                    <TableCell className="font-medium">{vehicle.name}</TableCell>
                    <TableCell>{vehicle.registration_number}</TableCell>
                    <TableCell className="capitalize">{vehicle.type}</TableCell>
                    <TableCell>
                      {driver?.full_name || 'Unassigned'}
                      {driver?.employee_id ? (
                        <span className="block text-xs text-muted-foreground">
                          {driver.employee_id}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Badge className={statusMeta.className}>{statusMeta.label}</Badge>
                    </TableCell>
                    <TableCell>
                      {lastTrip?.departure_at
                        ? `${formatShortDate(lastTrip.departure_at)} · ${
                            lastTrip.to_location || 'Unknown destination'
                          }`
                        : 'No trips yet'}
                    </TableCell>
                  </TableRow>
                );
              })}
              {!vehicleRows.length ? (
                <TableRow>
                  <TableCell className="h-24 text-center text-muted-foreground" colSpan={6}>
                    <div className="flex flex-col items-center gap-2">
                      <BusFront className="h-5 w-5" />
                      <span>No vehicles have been added yet.</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <CardHeader>
            <CardTitle>Trip history</CardTitle>
            <CardDescription>
              Latest route records with driver, distance, fuel use, and estimated trip cost.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead>Vehicle</TableHead>
                  <TableHead>Driver</TableHead>
                  <TableHead>Route</TableHead>
                  <TableHead>Dates</TableHead>
                  <TableHead>KM</TableHead>
                  <TableHead>Fuel cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {historyRows.map((trip) => (
                  <TableRow key={trip.id}>
                    <TableCell className="font-medium">
                      {takeRelation(trip.vehicles)?.name || 'Unknown vehicle'}
                    </TableCell>
                    <TableCell>
                      {takeRelation(trip.workers)?.full_name || 'Unassigned'}
                    </TableCell>
                    <TableCell>
                      {trip.from_location || 'Unknown'} → {trip.to_location || 'Unknown'}
                    </TableCell>
                    <TableCell>
                      {trip.departure_at ? format(new Date(trip.departure_at), 'MMM d, h:mm a') : 'Not set'}
                      <span className="block text-xs text-muted-foreground">
                        {trip.return_at
                          ? `Returned ${format(new Date(trip.return_at), 'MMM d, h:mm a')}`
                          : 'Still active'}
                      </span>
                    </TableCell>
                    <TableCell>{trip.km_driven ?? 0}</TableCell>
                    <TableCell>{formatCurrency(trip.fuel_cost)}</TableCell>
                  </TableRow>
                ))}
                {!historyRows.length ? (
                  <TableRow>
                    <TableCell className="h-24 text-center text-muted-foreground" colSpan={6}>
                      No trips have been logged yet.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Monthly transport cost by vehicle</CardTitle>
            <CardDescription>
              Estimated fuel cost attributed to trips during the current month.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TransportCostChart points={monthlyCostPoints} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
