import { addDays, format, isAfter, startOfMonth } from 'date-fns';

import type { Asset, Tenant } from '@/types';

export const OPERATIONS_STORAGE_BUCKET = 'operations-documents';

export const ASSET_CATEGORY_OPTIONS = [
  'generator',
  'vehicle',
  'machine',
  'equipment',
  'other',
] as const;

export const ASSET_STATUS_OPTIONS = [
  'operational',
  'due_for_service',
  'under_repair',
  'decommissioned',
] as const;

export const MAINTENANCE_TYPE_OPTIONS = [
  'routine',
  'repair',
  'emergency',
] as const;

export const VEHICLE_TYPE_OPTIONS = ['truck', 'van', 'bus', 'other'] as const;

export const VEHICLE_STATUS_OPTIONS = [
  'available',
  'in_transit',
  'maintenance',
  'decommissioned',
] as const;

export type AssetCategoryOption = (typeof ASSET_CATEGORY_OPTIONS)[number];
export type AssetStatusOption = (typeof ASSET_STATUS_OPTIONS)[number];
export type MaintenanceTypeOption = (typeof MAINTENANCE_TYPE_OPTIONS)[number];
export type VehicleTypeOption = (typeof VEHICLE_TYPE_OPTIONS)[number];
export type VehicleStatusOption = (typeof VEHICLE_STATUS_OPTIONS)[number];

export type MaintenanceAlertRow = Pick<
  Asset,
  'id' | 'name' | 'category' | 'location' | 'next_service_due' | 'status'
>;

export type GeneratorRuntimePoint = {
  date_label: string;
  runtime_hours: number;
};

export type TransportCostPoint = {
  vehicle_name: string;
  total_cost: number;
};

export function isOperationsModuleEnabled(tenant: Tenant | null | undefined) {
  const modules = tenant?.settings?.modules;

  return Boolean(
    modules?.assets ||
      modules?.maintenance ||
      modules?.fuel ||
      modules?.transport
  );
}

export function isMaintenanceModuleEnabled(tenant: Tenant | null | undefined) {
  const modules = tenant?.settings?.modules;
  return Boolean(modules?.assets || modules?.maintenance);
}

export function isFuelModuleEnabled(tenant: Tenant | null | undefined) {
  const modules = tenant?.settings?.modules;
  return Boolean(modules?.assets || modules?.fuel);
}

export function isTransportModuleEnabled(tenant: Tenant | null | undefined) {
  const modules = tenant?.settings?.modules;
  return Boolean(modules?.assets || modules?.transport);
}

export function getAssetStatusMeta(asset: Pick<Asset, 'status' | 'next_service_due'>) {
  const today = new Date();
  const nextServiceDue = asset.next_service_due
    ? new Date(`${asset.next_service_due}T00:00:00`)
    : null;

  let status: AssetStatusOption = asset.status;

  if (
    asset.status === 'operational' &&
    nextServiceDue &&
    !isAfter(nextServiceDue, today)
  ) {
    status = 'due_for_service';
  }

  switch (status) {
    case 'operational':
      return {
        label: 'Operational',
        className:
          'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50',
      };
    case 'due_for_service':
      return {
        label: 'Due for service',
        className:
          'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-50',
      };
    case 'under_repair':
      return {
        label: 'Under repair',
        className: 'border-red-200 bg-red-50 text-red-700 hover:bg-red-50',
      };
    default:
      return {
        label: 'Decommissioned',
        className:
          'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-100',
      };
  }
}

export function getVehicleStatusMeta(status: VehicleStatusOption | string | null | undefined) {
  switch (status) {
    case 'in_transit':
      return {
        label: 'In transit',
        className:
          'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-50',
      };
    case 'maintenance':
      return {
        label: 'Maintenance',
        className:
          'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-50',
      };
    case 'decommissioned':
      return {
        label: 'Decommissioned',
        className:
          'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-100',
      };
    default:
      return {
        label: 'Available',
        className:
          'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50',
      };
  }
}

export function getMaintenanceTypeMeta(type: MaintenanceTypeOption | string | null | undefined) {
  switch (type) {
    case 'repair':
      return {
        label: 'Repair',
        className: 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-50',
      };
    case 'emergency':
      return {
        label: 'Emergency',
        className:
          'border-red-200 bg-red-50 text-red-700 hover:bg-red-50',
      };
    default:
      return {
        label: 'Routine',
        className:
          'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50',
      };
  }
}

export function formatCurrency(value: number | null | undefined) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(Number(value ?? 0));
}

export function formatMetric(value: number | null | undefined, maximumFractionDigits = 2) {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits,
  }).format(Number(value ?? 0));
}

export function formatShortDate(value: string | null | undefined) {
  if (!value) {
    return 'Not set';
  }

  return format(new Date(value), 'MMM d, yyyy');
}

export function getMonthStart(value = new Date()) {
  return startOfMonth(value);
}

export function buildUpcomingWindow(days = 7) {
  const today = new Date();
  return {
    today,
    endDate: addDays(today, days),
    todayIso: format(today, 'yyyy-MM-dd'),
    endDateIso: format(addDays(today, days), 'yyyy-MM-dd'),
  };
}

export function computePercentageChange(current: number, previous: number) {
  if (!previous && !current) {
    return 0;
  }

  if (!previous) {
    return 100;
  }

  return ((current - previous) / previous) * 100;
}

export function getTrendMeta(current: number, previous: number) {
  const delta = computePercentageChange(current, previous);

  return {
    delta,
    direction:
      delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat',
    label:
      delta > 0
        ? `+${formatMetric(delta)}% vs last month`
        : delta < 0
          ? `${formatMetric(delta)}% vs last month`
          : 'Flat vs last month',
  } as const;
}
