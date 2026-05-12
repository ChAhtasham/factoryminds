'use client';

import { useMemo, useState, useTransition } from 'react';
import { Gauge, Loader2, Plus } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { logFuelPurchase, logGeneratorRun } from '@/app/actions/operations';
import { formatCurrency, formatMetric } from '@/lib/operations';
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

type FuelAsset = {
  id: string;
  name: string;
  category: string;
};

type GeneratorRuntimePoint = {
  date_label: string;
  runtime_hours: number;
};

export function FuelPurchaseSheet({
  assets,
  tenantSlug,
}: {
  assets: FuelAsset[];
  tenantSlug: string;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);
  const { toast } = useToast();
  const [formState, setFormState] = useState(() => ({
    assetId: assets[0]?.id ?? '',
    liters: '',
    costPerLiter: '',
    supplier: '',
    invoiceNumber: '',
    loggedAt: new Date().toISOString().slice(0, 10),
  }));

  const totalCost = useMemo(() => {
    const liters = Number(formState.liters || 0);
    const costPerLiter = Number(formState.costPerLiter || 0);
    return liters * costPerLiter;
  }, [formState.costPerLiter, formState.liters]);

  const resetState = () => {
    setFormState({
      assetId: assets[0]?.id ?? '',
      liters: '',
      costPerLiter: '',
      supplier: '',
      invoiceNumber: '',
      loggedAt: new Date().toISOString().slice(0, 10),
    });
    setInvoiceFile(null);
  };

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
          Log fuel purchase
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>Log fuel purchase</SheetTitle>
          <SheetDescription>
            Record generator and fleet fuel purchases with invoice evidence.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 py-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Asset">
              <Select
                value={formState.assetId}
                onValueChange={(value) =>
                  setFormState((current) => ({
                    ...current,
                    assetId: value,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select asset" />
                </SelectTrigger>
                <SelectContent>
                  {assets.map((asset) => (
                    <SelectItem key={asset.id} value={asset.id}>
                      {asset.name} · {asset.category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Date">
              <Input
                type="date"
                value={formState.loggedAt}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    loggedAt: event.target.value,
                  }))
                }
              />
            </Field>

            <Field label="Liters">
              <Input
                min={0}
                step="0.01"
                type="number"
                value={formState.liters}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    liters: event.target.value,
                  }))
                }
              />
            </Field>

            <Field label="Cost per liter">
              <Input
                min={0}
                step="0.01"
                type="number"
                value={formState.costPerLiter}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    costPerLiter: event.target.value,
                  }))
                }
              />
            </Field>

            <Field label="Supplier">
              <Input
                value={formState.supplier}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    supplier: event.target.value,
                  }))
                }
                placeholder="Shell / Local vendor"
              />
            </Field>

            <Field label="Invoice number">
              <Input
                value={formState.invoiceNumber}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    invoiceNumber: event.target.value,
                  }))
                }
              />
            </Field>
          </div>

          <Field label="Invoice image / PDF">
            <Input
              accept=".pdf,image/*"
              type="file"
              onChange={(event) => setInvoiceFile(event.target.files?.[0] ?? null)}
            />
          </Field>

          <div className="rounded-2xl border bg-muted/20 p-4 text-sm">
            <span className="text-muted-foreground">Estimated total:</span>{' '}
            <span className="font-semibold">{formatCurrency(totalCost)}</span>
          </div>

          <Button
            className="w-full"
            disabled={isPending}
            onClick={() => {
              startTransition(async () => {
                const formData = new FormData();
                formData.append('tenantSlug', tenantSlug);
                formData.append('assetId', formState.assetId);
                formData.append('liters', formState.liters);
                formData.append('costPerLiter', formState.costPerLiter);
                formData.append('supplier', formState.supplier);
                formData.append('invoiceNumber', formState.invoiceNumber);
                formData.append('loggedAt', formState.loggedAt);
                if (invoiceFile) {
                  formData.append('invoice', invoiceFile);
                }

                const result = await logFuelPurchase(formData);

                if (!result.success) {
                  toast({
                    title: 'Unable to log fuel purchase',
                    description: result.error,
                    variant: 'destructive',
                  });
                  return;
                }

                toast({
                  title: 'Fuel purchase recorded',
                  description: `Total recorded spend: ${formatCurrency(totalCost)}.`,
                });
                setOpen(false);
              });
            }}
          >
            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save fuel purchase
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function GeneratorRunSheet({
  generators,
  tenantSlug,
}: {
  generators: FuelAsset[];
  tenantSlug: string;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const [formState, setFormState] = useState(() => ({
    assetId: generators[0]?.id ?? '',
    date: new Date().toISOString().slice(0, 10),
    runtimeHours: '',
    unitsGenerated: '',
    fuelConsumed: '',
    notes: '',
  }));

  const resetState = () =>
    setFormState({
      assetId: generators[0]?.id ?? '',
      date: new Date().toISOString().slice(0, 10),
      runtimeHours: '',
      unitsGenerated: '',
      fuelConsumed: '',
      notes: '',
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
          <Gauge className="mr-2 h-4 w-4" />
          Log generator run
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>Log generator performance</SheetTitle>
          <SheetDescription>
            Capture runtime, units generated, and fuel consumed for each generator.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 py-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Generator">
              <Select
                value={formState.assetId}
                onValueChange={(value) =>
                  setFormState((current) => ({
                    ...current,
                    assetId: value,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select generator" />
                </SelectTrigger>
                <SelectContent>
                  {generators.map((generator) => (
                    <SelectItem key={generator.id} value={generator.id}>
                      {generator.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Date">
              <Input
                type="date"
                value={formState.date}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    date: event.target.value,
                  }))
                }
              />
            </Field>

            <Field label="Runtime hours">
              <Input
                min={0}
                step="0.1"
                type="number"
                value={formState.runtimeHours}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    runtimeHours: event.target.value,
                  }))
                }
              />
            </Field>

            <Field label="Units generated">
              <Input
                min={0}
                step="0.1"
                type="number"
                value={formState.unitsGenerated}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    unitsGenerated: event.target.value,
                  }))
                }
              />
            </Field>

            <Field label="Fuel consumed (liters)">
              <Input
                min={0}
                step="0.1"
                type="number"
                value={formState.fuelConsumed}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    fuelConsumed: event.target.value,
                  }))
                }
              />
            </Field>
          </div>

          <Field label="Notes">
            <Textarea
              value={formState.notes}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  notes: event.target.value,
                }))
              }
              placeholder="Load profile, outage context, or operator notes."
            />
          </Field>

          <Button
            className="w-full"
            disabled={isPending}
            onClick={() => {
              startTransition(async () => {
                const result = await logGeneratorRun({
                  tenantSlug,
                  assetId: formState.assetId,
                  date: formState.date,
                  runtimeHours: Number(formState.runtimeHours || 0),
                  unitsGenerated: Number(formState.unitsGenerated || 0),
                  fuelConsumed: Number(formState.fuelConsumed || 0),
                  notes: formState.notes,
                });

                if (!result.success) {
                  toast({
                    title: 'Unable to log generator performance',
                    description: result.error,
                    variant: 'destructive',
                  });
                  return;
                }

                toast({
                  title: 'Generator run recorded',
                  description: 'Performance metrics are now reflected in the dashboard.',
                });
                setOpen(false);
              });
            }}
          >
            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save generator run
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function GeneratorRuntimeChart({
  points,
}: {
  points: GeneratorRuntimePoint[];
}) {
  return (
    <div className="h-[320px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="date_label" tickLine={false} axisLine={false} />
          <YAxis tickLine={false} axisLine={false} />
          <Tooltip formatter={(value) => `${formatMetric(Number(value), 1)} hrs`} />
          <Line
            type="monotone"
            dataKey="runtime_hours"
            name="Runtime hours"
            stroke="#1d4ed8"
            strokeWidth={2.5}
            dot={false}
          />
        </LineChart>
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
