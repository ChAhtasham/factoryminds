'use client';

import { useState, useTransition } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Loader2, Plus, Route } from 'lucide-react';

import { logTransportTrip, upsertVehicle } from '@/app/actions/operations';
import { formatCurrency, VEHICLE_STATUS_OPTIONS, VEHICLE_TYPE_OPTIONS } from '@/lib/operations';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';

type WorkerOption = {
  id: string;
  full_name: string;
  employee_id: string;
};

type VehicleOption = {
  id: string;
  name: string;
  registration_number: string;
  driver_id: string | null;
};

type TransportCostPoint = {
  vehicle_name: string;
  total_cost: number;
};

export function VehicleFormSheet({
  tenantSlug,
  workers,
}: {
  tenantSlug: string;
  workers: WorkerOption[];
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const [formState, setFormState] = useState(() => ({
    name: '',
    registrationNumber: '',
    type: 'truck',
    driverId: '',
    status: 'available',
  }));

  const resetState = () =>
    setFormState({
      name: '',
      registrationNumber: '',
      type: 'truck',
      driverId: '',
      status: 'available',
    });

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) {
          resetState();
        }
      }}
    >
      <SheetTrigger asChild>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          Add vehicle
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>Add vehicle</SheetTitle>
          <SheetDescription>
            Register fleet inventory and align each vehicle to a driver.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 py-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Vehicle name">
              <Input
                value={formState.name}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="Dispatch Van 02"
              />
            </Field>

            <Field label="Registration">
              <Input
                value={formState.registrationNumber}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    registrationNumber: event.target.value,
                  }))
                }
                placeholder="ABC-123"
              />
            </Field>

            <Field label="Vehicle type">
              <Select
                value={formState.type}
                onValueChange={(value) =>
                  setFormState((current) => ({
                    ...current,
                    type: value,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {VEHICLE_TYPE_OPTIONS.map((typeOption) => (
                    <SelectItem key={typeOption} value={typeOption}>
                      {formatToken(typeOption)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Assigned driver">
              <Select
                value={formState.driverId || 'none'}
                onValueChange={(value) =>
                  setFormState((current) => ({
                    ...current,
                    driverId: value === 'none' ? '' : value,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select driver" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No driver assigned</SelectItem>
                  {workers.map((worker) => (
                    <SelectItem key={worker.id} value={worker.id}>
                      {worker.full_name} · {worker.employee_id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Status">
              <Select
                value={formState.status}
                onValueChange={(value) =>
                  setFormState((current) => ({
                    ...current,
                    status: value,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {VEHICLE_STATUS_OPTIONS.map((statusOption) => (
                    <SelectItem key={statusOption} value={statusOption}>
                      {formatToken(statusOption)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Button
            className="w-full"
            disabled={isPending}
            onClick={() => {
              startTransition(async () => {
                const result = await upsertVehicle({
                  tenantSlug,
                  vehicleId: null,
                  name: formState.name,
                  registrationNumber: formState.registrationNumber,
                  type: formState.type as (typeof VEHICLE_TYPE_OPTIONS)[number],
                  driverId: formState.driverId || null,
                  status: formState.status as (typeof VEHICLE_STATUS_OPTIONS)[number],
                });

                if (!result.success) {
                  toast({
                    title: 'Unable to save vehicle',
                    description: result.error,
                    variant: 'destructive',
                  });
                  return;
                }

                toast({
                  title: 'Vehicle added',
                  description: `${formState.name} is now available in fleet operations.`,
                });
                setOpen(false);
              });
            }}
          >
            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save vehicle
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function TripLogSheet({
  tenantSlug,
  vehicles,
  workers,
}: {
  tenantSlug: string;
  vehicles: VehicleOption[];
  workers: WorkerOption[];
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const [formState, setFormState] = useState(() => ({
    vehicleId: vehicles[0]?.id ?? '',
    purpose: '',
    fromLocation: '',
    toLocation: '',
    departureAt: '',
    returnAt: '',
    kmDriven: '',
    fuelUsed: '',
    driverId: vehicles[0]?.driver_id ?? '',
  }));

  const resetState = () =>
    setFormState({
      vehicleId: vehicles[0]?.id ?? '',
      purpose: '',
      fromLocation: '',
      toLocation: '',
      departureAt: '',
      returnAt: '',
      kmDriven: '',
      fuelUsed: '',
      driverId: vehicles[0]?.driver_id ?? '',
    });

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) {
          resetState();
        }
      }}
    >
      <SheetTrigger asChild>
        <Button variant="outline">
          <Route className="mr-2 h-4 w-4" />
          Log trip
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>Trip log</SheetTitle>
          <SheetDescription>
            Record dispatch activity, route distance, and return status for fleet trips.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 py-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Vehicle">
              <Select
                value={formState.vehicleId}
                onValueChange={(value) => {
                  const vehicle = vehicles.find((item) => item.id === value);
                  setFormState((current) => ({
                    ...current,
                    vehicleId: value,
                    driverId: vehicle?.driver_id ?? current.driverId,
                  }));
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select vehicle" />
                </SelectTrigger>
                <SelectContent>
                  {vehicles.map((vehicle) => (
                    <SelectItem key={vehicle.id} value={vehicle.id}>
                      {vehicle.name} · {vehicle.registration_number}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Driver">
              <Select
                value={formState.driverId || 'none'}
                onValueChange={(value) =>
                  setFormState((current) => ({
                    ...current,
                    driverId: value === 'none' ? '' : value,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select driver" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No driver selected</SelectItem>
                  {workers.map((worker) => (
                    <SelectItem key={worker.id} value={worker.id}>
                      {worker.full_name} · {worker.employee_id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="From">
              <Input
                value={formState.fromLocation}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    fromLocation: event.target.value,
                  }))
                }
                placeholder="Factory Gate"
              />
            </Field>

            <Field label="To">
              <Input
                value={formState.toLocation}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    toLocation: event.target.value,
                  }))
                }
                placeholder="Client Warehouse"
              />
            </Field>

            <Field label="Departure">
              <Input
                type="datetime-local"
                value={formState.departureAt}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    departureAt: event.target.value,
                  }))
                }
              />
            </Field>

            <Field label="Return">
              <Input
                type="datetime-local"
                value={formState.returnAt}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    returnAt: event.target.value,
                  }))
                }
              />
            </Field>

            <Field label="KM driven">
              <Input
                min={0}
                step="0.1"
                type="number"
                value={formState.kmDriven}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    kmDriven: event.target.value,
                  }))
                }
              />
            </Field>

            <Field label="Fuel used (liters)">
              <Input
                min={0}
                step="0.1"
                type="number"
                value={formState.fuelUsed}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    fuelUsed: event.target.value,
                  }))
                }
              />
            </Field>
          </div>

          <Field label="Purpose">
            <Textarea
              value={formState.purpose}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  purpose: event.target.value,
                }))
              }
              placeholder="Dispatch finished goods to customer warehouse."
            />
          </Field>

          <Button
            className="w-full"
            disabled={isPending}
            onClick={() => {
              startTransition(async () => {
                const result = await logTransportTrip({
                  tenantSlug,
                  vehicleId: formState.vehicleId,
                  purpose: formState.purpose,
                  fromLocation: formState.fromLocation,
                  toLocation: formState.toLocation,
                  departureAt: formState.departureAt,
                  returnAt: formState.returnAt || null,
                  kmDriven: Number(formState.kmDriven || 0),
                  fuelUsed: Number(formState.fuelUsed || 0),
                  driverId: formState.driverId || null,
                });

                if (!result.success) {
                  toast({
                    title: 'Unable to log trip',
                    description: result.error,
                    variant: 'destructive',
                  });
                  return;
                }

                toast({
                  title: 'Trip logged',
                  description: 'Fleet activity and status were updated.',
                });
                setOpen(false);
              });
            }}
          >
            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save trip
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function TransportCostChart({
  points,
}: {
  points: TransportCostPoint[];
}) {
  return (
    <div className="h-[320px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="vehicle_name" tickLine={false} axisLine={false} />
          <YAxis tickLine={false} axisLine={false} />
          <Tooltip formatter={(value) => formatCurrency(Number(value))} />
          <Bar dataKey="total_cost" fill="#0f766e" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Field({
  children,
  label,
}: {
  children: React.ReactNode;
  label: string;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function formatToken(value: string) {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
