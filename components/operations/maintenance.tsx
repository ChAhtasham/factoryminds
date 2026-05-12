'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  CalendarClock,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Send,
  Wrench,
} from 'lucide-react';

import {
  logMaintenance,
  scheduleNextService,
  sendMaintenanceDigest,
  upsertAsset,
} from '@/app/actions/operations';
import {
  ASSET_CATEGORY_OPTIONS,
  ASSET_STATUS_OPTIONS,
  MAINTENANCE_TYPE_OPTIONS,
  formatCurrency,
  formatShortDate,
  getMaintenanceTypeMeta,
} from '@/lib/operations';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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

type AssetOption = {
  id: string;
  name: string;
  category: string;
  location: string | null;
  next_service_due: string | null;
  status: string;
};

type AssetAlert = AssetOption;

type MaintenanceLogOption = {
  assetId: string;
  tenantSlug: string;
};

type AssetFormSheetProps = {
  tenantSlug: string;
  asset?: {
    id: string;
    name: string;
    category: string;
    serial_number: string | null;
    location: string | null;
    purchase_date: string | null;
    last_serviced: string | null;
    next_service_due: string | null;
    status: string;
    notes: string | null;
  };
};

export function AssetCategoryFilter() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const category = searchParams.get('category') || 'all';

  return (
    <div className="space-y-1.5">
      <Label className="text-[10px] font-bold uppercase text-muted-foreground">
        Category
      </Label>
      <Select
        value={category}
        onValueChange={(value) => {
          const params = new URLSearchParams(searchParams.toString());
          if (value === 'all') {
            params.delete('category');
          } else {
            params.set('category', value);
          }
          router.push(`${pathname}${params.toString() ? `?${params.toString()}` : ''}`);
        }}
      >
        <SelectTrigger className="w-[220px] bg-background">
          <SelectValue placeholder="All categories" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All categories</SelectItem>
          {ASSET_CATEGORY_OPTIONS.map((categoryOption) => (
            <SelectItem key={categoryOption} value={categoryOption}>
              {formatToken(categoryOption)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function AssetFormSheet({ tenantSlug, asset }: AssetFormSheetProps) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const [formState, setFormState] = useState(() => getInitialAssetState(asset));

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setFormState(getInitialAssetState(asset));
    }
  };

  const handleSubmit = () => {
    startTransition(async () => {
      const result = await upsertAsset({
        tenantSlug,
        assetId: asset?.id ?? null,
        name: formState.name,
        category: formState.category as (typeof ASSET_CATEGORY_OPTIONS)[number],
        serialNumber: formState.serialNumber,
        location: formState.location,
        purchaseDate: formState.purchaseDate || null,
        lastServiced: formState.lastServiced || null,
        nextServiceDue: formState.nextServiceDue || null,
        status: formState.status as (typeof ASSET_STATUS_OPTIONS)[number],
        notes: formState.notes,
      });

      if (!result.success) {
        toast({
          title: 'Unable to save asset',
          description: result.error,
          variant: 'destructive',
        });
        return;
      }

      toast({
        title: asset ? 'Asset updated' : 'Asset created',
        description: `${formState.name} is now part of the maintenance register.`,
      });
      setOpen(false);
    });
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        {asset ? (
          <Button size="sm" variant="outline">
            <Pencil className="mr-2 h-4 w-4" />
            Edit asset
          </Button>
        ) : (
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            Add asset
          </Button>
        )}
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{asset ? 'Edit asset' : 'Add asset'}</SheetTitle>
          <SheetDescription>
            Register serviceable equipment, generators, vehicles, and factory
            assets.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 py-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Asset name">
              <Input
                value={formState.name}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="Backup Generator A"
              />
            </Field>

            <Field label="Category">
              <Select
                value={formState.category}
                onValueChange={(value) =>
                  setFormState((current) => ({
                    ...current,
                    category: value,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {ASSET_CATEGORY_OPTIONS.map((categoryOption) => (
                    <SelectItem key={categoryOption} value={categoryOption}>
                      {formatToken(categoryOption)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Serial number">
              <Input
                value={formState.serialNumber}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    serialNumber: event.target.value,
                  }))
                }
                placeholder="SN-100238"
              />
            </Field>

            <Field label="Location">
              <Input
                value={formState.location}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    location: event.target.value,
                  }))
                }
                placeholder="Power House"
              />
            </Field>

            <Field label="Purchase date">
              <Input
                type="date"
                value={formState.purchaseDate}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    purchaseDate: event.target.value,
                  }))
                }
              />
            </Field>

            <Field label="Last serviced">
              <Input
                type="date"
                value={formState.lastServiced}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    lastServiced: event.target.value,
                  }))
                }
              />
            </Field>

            <Field label="Next service due">
              <Input
                type="date"
                value={formState.nextServiceDue}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    nextServiceDue: event.target.value,
                  }))
                }
              />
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
                  {ASSET_STATUS_OPTIONS.map((statusOption) => (
                    <SelectItem key={statusOption} value={statusOption}>
                      {formatToken(statusOption)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
              placeholder="Any service constraints, spare parts notes, or contract details."
            />
          </Field>

          <Button className="w-full" disabled={isPending} onClick={handleSubmit}>
            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save asset
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function MaintenanceLogSheet({ assetId, tenantSlug }: MaintenanceLogOption) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const [formState, setFormState] = useState(() => ({
    type: 'routine',
    description: '',
    performedBy: '',
    cost: '',
    loggedAt: new Date().toISOString().slice(0, 10),
    notes: '',
  }));
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);

  const resetState = () => {
    setFormState({
      type: 'routine',
      description: '',
      performedBy: '',
      cost: '',
      loggedAt: new Date().toISOString().slice(0, 10),
      notes: '',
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
          <Wrench className="mr-2 h-4 w-4" />
          Log maintenance
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>Log maintenance</SheetTitle>
          <SheetDescription>
            Record routine work, repairs, emergency service, and invoice evidence.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 py-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type">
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
                  {MAINTENANCE_TYPE_OPTIONS.map((typeOption) => (
                    <SelectItem key={typeOption} value={typeOption}>
                      {formatToken(typeOption)}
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

            <Field label="Performed by">
              <Input
                value={formState.performedBy}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    performedBy: event.target.value,
                  }))
                }
                placeholder="Power Team / External Vendor"
              />
            </Field>

            <Field label="Cost">
              <Input
                min={0}
                step="0.01"
                type="number"
                value={formState.cost}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    cost: event.target.value,
                  }))
                }
                placeholder="1250"
              />
            </Field>
          </div>

          <Field label="Description">
            <Textarea
              value={formState.description}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
              placeholder="Describe the repair, replaced parts, or inspection work."
            />
          </Field>

          <Field label="Notes">
            <Textarea
              value={formState.notes}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  notes: event.target.value,
                }))
              }
              placeholder="Optional internal notes."
            />
          </Field>

          <Field label="Invoice / evidence">
            <Input
              accept=".pdf,image/*"
              type="file"
              onChange={(event) =>
                setInvoiceFile(event.target.files?.[0] ?? null)
              }
            />
          </Field>

          <Button
            className="w-full"
            disabled={isPending}
            onClick={() => {
              startTransition(async () => {
                const formData = new FormData();
                formData.append('tenantSlug', tenantSlug);
                formData.append('assetId', assetId);
                formData.append('type', formState.type);
                formData.append('description', formState.description);
                formData.append('performedBy', formState.performedBy);
                formData.append('cost', formState.cost);
                formData.append('loggedAt', formState.loggedAt);
                formData.append('notes', formState.notes);
                if (invoiceFile) {
                  formData.append('invoice', invoiceFile);
                }

                const result = await logMaintenance(formData);

                if (!result.success) {
                  toast({
                    title: 'Unable to save maintenance log',
                    description: result.error,
                    variant: 'destructive',
                  });
                  return;
                }

                toast({
                  title: 'Maintenance recorded',
                  description: 'The maintenance history has been updated.',
                });
                setOpen(false);
              });
            }}
          >
            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save maintenance log
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function ScheduleServiceSheet({
  assetId,
  currentDueDate,
  tenantSlug,
}: {
  assetId: string;
  currentDueDate: string | null;
  tenantSlug: string;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const [nextServiceDue, setNextServiceDue] = useState(
    currentDueDate ?? new Date().toISOString().slice(0, 10)
  );

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) {
          setNextServiceDue(currentDueDate ?? new Date().toISOString().slice(0, 10));
        }
      }}
    >
      <SheetTrigger asChild>
        <Button variant="outline">
          <CalendarClock className="mr-2 h-4 w-4" />
          Schedule next service
        </Button>
      </SheetTrigger>
      <SheetContent className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Schedule next service</SheetTitle>
          <SheetDescription>
            Set the next service date and notify owners immediately.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 py-6">
          <Field label="Next service due">
            <Input
              type="date"
              value={nextServiceDue}
              onChange={(event) => setNextServiceDue(event.target.value)}
            />
          </Field>

          <Button
            className="w-full"
            disabled={isPending}
            onClick={() => {
              startTransition(async () => {
                const result = await scheduleNextService({
                  tenantSlug,
                  assetId,
                  nextServiceDue,
                });

                if (!result.success) {
                  toast({
                    title: 'Unable to schedule service',
                    description: result.error,
                    variant: 'destructive',
                  });
                  return;
                }

                toast({
                  title: 'Service scheduled',
                  description:
                    result.warning ||
                    `Next service date saved for ${formatShortDate(nextServiceDue)}.`,
                });
                setOpen(false);
              });
            }}
          >
            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save service date
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function MaintenanceDigestButton({ tenantSlug }: { tenantSlug: string }) {
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  return (
    <Button
      disabled={isPending}
      onClick={() => {
        startTransition(async () => {
          const result = await sendMaintenanceDigest({ tenantSlug });

          if (!result.success) {
            toast({
              title: 'Unable to send digest',
              description: result.error,
              variant: 'destructive',
            });
            return;
          }

          toast({
            title: 'Weekly digest processed',
            description:
              result.warning || 'Upcoming maintenance digest was sent to owners.',
          });
        });
      }}
      variant="outline"
    >
      {isPending ? (
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      ) : (
        <Send className="mr-2 h-4 w-4" />
      )}
      Send weekly digest
    </Button>
  );
}

export function MaintenanceAlertCards({
  alerts,
  tenantSlug,
}: {
  alerts: AssetAlert[];
  tenantSlug: string;
}) {
  if (!alerts.length) {
    return null;
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {alerts.map((asset) => (
        <MaintenanceAlertCard asset={asset} key={asset.id} tenantSlug={tenantSlug} />
      ))}
    </div>
  );
}

export function MaintenanceTimeline({
  entries,
}: {
  entries: Array<{
    id: string;
    type: string | null;
    description: string | null;
    performed_by: string | null;
    cost: number | null;
    invoice_url: string | null;
    notes: string | null;
    logged_at: string;
  }>;
}) {
  return (
    <div className="space-y-4">
      {entries.map((entry) => {
        const meta = getMaintenanceTypeMeta(entry.type);

        return (
          <div
            className="relative rounded-2xl border bg-card p-5 shadow-sm"
            key={entry.id}
          >
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-2">
                <Badge className={meta.className}>{meta.label}</Badge>
                <div className="space-y-1">
                  <p className="font-medium">{entry.description || 'No description'}</p>
                  <p className="text-sm text-muted-foreground">
                    Performed by {entry.performed_by || 'Unspecified'}
                  </p>
                </div>
              </div>
              <div className="space-y-1 text-sm text-muted-foreground lg:text-right">
                <p>{formatShortDate(entry.logged_at)}</p>
                <p>{formatCurrency(entry.cost)}</p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
              {entry.invoice_url ? (
                <a
                  className="inline-flex items-center gap-2 text-primary hover:underline"
                  href={entry.invoice_url}
                  rel="noreferrer"
                  target="_blank"
                >
                  <FileText className="h-4 w-4" />
                  View invoice
                </a>
              ) : (
                <span className="text-muted-foreground">No invoice attached</span>
              )}
              {entry.notes ? (
                <span className="text-muted-foreground">Notes: {entry.notes}</span>
              ) : null}
            </div>
          </div>
        );
      })}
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

function MaintenanceAlertCard({
  asset,
  tenantSlug,
}: {
  asset: AssetAlert;
  tenantSlug: string;
}) {
  const dueDate = asset.next_service_due
    ? new Date(`${asset.next_service_due}T00:00:00`)
    : null;
  const today = new Date();
  const isOverdue = dueDate ? dueDate < new Date(today.toDateString()) : false;

  return (
    <Link href={`/${tenantSlug}/maintenance/assets/${asset.id}`}>
      <Card className="border-amber-200 bg-amber-50/80 transition-colors hover:bg-amber-100/60">
        <CardContent className="space-y-3 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-amber-950">{asset.name}</p>
              <p className="text-sm text-amber-800">
                {formatToken(asset.category)}
                {asset.location ? ` · ${asset.location}` : ''}
              </p>
            </div>
            <Badge className="border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-100">
              {isOverdue ? 'Overdue' : 'Due'} {formatShortDate(asset.next_service_due)}
            </Badge>
          </div>
          <p className="text-sm text-amber-900">
            {isOverdue
              ? 'This asset is past its planned service date. Review its maintenance history and assign a technician.'
              : 'Service is due within the next seven days. Review the asset history and confirm a service slot.'}
          </p>
        </CardContent>
      </Card>
    </Link>
  );
}

function getInitialAssetState(asset?: AssetFormSheetProps['asset']) {
  return {
    name: asset?.name ?? '',
    category: asset?.category ?? 'equipment',
    serialNumber: asset?.serial_number ?? '',
    location: asset?.location ?? '',
    purchaseDate: asset?.purchase_date ?? '',
    lastServiced: asset?.last_serviced ?? '',
    nextServiceDue: asset?.next_service_due ?? '',
    status: asset?.status ?? 'operational',
    notes: asset?.notes ?? '',
  };
}

function formatToken(value: string) {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
