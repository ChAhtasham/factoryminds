import { SidebarProvider, Sidebar, SidebarContent, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarGroup, SidebarGroupLabel, SidebarGroupContent, SidebarTrigger, SidebarFooter } from '@/components/ui/sidebar';
import { 
  LayoutDashboard, Users, Clock, Building, ClipboardCheck, 
  Truck, ShieldAlert, Calendar, Bell, Wrench, Package, Fuel, Settings
} from 'lucide-react';
import Link from 'next/link';
import { UserNav } from '@/components/shared/user-nav';
import { RoutePrefetch } from '@/components/shared/route-prefetch';
import { Badge } from '@/components/ui/badge';
import { redirect } from 'next/navigation';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { requireTenantAccess } from '@/lib/auth';
import {
  isFuelModuleEnabled,
  isMaintenanceModuleEnabled,
  isTransportModuleEnabled,
} from '@/lib/operations';
import { getTenantBySlug } from '@/lib/tenant';

export default async function ClientLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const [tenant] = await Promise.all([
    getTenantBySlug(tenantSlug),
    requireTenantAccess(tenantSlug),
  ]);

  if (!tenant) redirect('/login');

  const modules = tenant.settings?.modules || {};
  const maintenanceEnabled = isMaintenanceModuleEnabled(tenant);
  const fuelEnabled = isFuelModuleEnabled(tenant);
  const transportEnabled = isTransportModuleEnabled(tenant);
  const prefetchRoutes = [
    `/${tenantSlug}/dashboard`,
    `/${tenantSlug}/workers`,
    `/${tenantSlug}/departments`,
    `/${tenantSlug}/tasks`,
    `/${tenantSlug}/settings`,
  ];

  if (modules.attendance) {
    prefetchRoutes.push(
      `/${tenantSlug}/attendance`,
      `/${tenantSlug}/attendance/analytics`
    );
  }

  if (modules.compliance) {
    prefetchRoutes.push(`/${tenantSlug}/compliance`);
  }

  prefetchRoutes.push(`/${tenantSlug}/departments/lines`);

  if (maintenanceEnabled) {
    prefetchRoutes.push(`/${tenantSlug}/maintenance`);
  }

  if (fuelEnabled) {
    prefetchRoutes.push(`/${tenantSlug}/fuel`);
  }

  if (transportEnabled) {
    prefetchRoutes.push(`/${tenantSlug}/transport`);
  }

  return (
    <SidebarProvider>
      <RoutePrefetch routes={prefetchRoutes} />
      <div className="flex min-h-screen w-full min-w-0 bg-muted/20">
        <Sidebar variant="sidebar" collapsible="icon">
          <SidebarHeader className="p-4 flex flex-row items-center justify-between border-b bg-background/50">
            <div className="flex flex-col gap-1 overflow-hidden">
              <span className="font-bold text-lg truncate leading-none">{tenant.name}</span>
              <Badge variant="secondary" className="w-fit text-[10px] h-4 py-0 uppercase tracking-tighter">
                {tenant.industry_type || 'Industrial'}
              </Badge>
            </div>
          </SidebarHeader>
          <SidebarContent>
            {/* Overview Section */}
            <SidebarGroup>
              <SidebarGroupLabel>Overview</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild tooltip="Dashboard">
                      <Link href={`/${tenantSlug}/dashboard`} prefetch>
                        <LayoutDashboard className="h-4 w-4" />
                        <span>Dashboard</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            {/* Workforce Section */}
            <SidebarGroup>
              <SidebarGroupLabel>Workforce</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild tooltip="Workers">
                      <Link href={`/${tenantSlug}/workers`} prefetch>
                        <Users className="h-4 w-4" />
                        <span>Workers</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  {modules.attendance && (
                    <SidebarMenuItem>
                      <SidebarMenuButton asChild tooltip="Attendance">
                        <Link href={`/${tenantSlug}/attendance`} prefetch>
                          <Clock className="h-4 w-4" />
                          <span>Attendance</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )}
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild tooltip="Departments">
                      <Link href={`/${tenantSlug}/departments`} prefetch>
                        <Building className="h-4 w-4" />
                        <span>Departments</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild tooltip="Shifts">
                      <Link href={`/${tenantSlug}/departments?tab=shifts`} prefetch>
                        <Calendar className="h-4 w-4" />
                        <span>Shifts</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            {/* Operations Section */}
            <SidebarGroup>
              <SidebarGroupLabel>Operations</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild tooltip="Tasks & Duties">
                      <Link href={`/${tenantSlug}/tasks`} prefetch>
                        <ClipboardCheck className="h-4 w-4" />
                        <span>Tasks & Duties</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild tooltip="Production Lines">
                      <Link href={`/${tenantSlug}/departments/lines`} prefetch>
                        <Package className="h-4 w-4" />
                        <span>Production Lines</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            {/* Compliance Section */}
            {modules.compliance && (
              <SidebarGroup>
                <SidebarGroupLabel>Compliance</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton asChild tooltip="Reports">
                        <Link href={`/${tenantSlug}/compliance`} prefetch>
                          <ShieldAlert className="h-4 w-4" />
                          <span>Reports</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            )}

            {/* Assets Section */}
            {(maintenanceEnabled || fuelEnabled || transportEnabled) && (
              <SidebarGroup>
                <SidebarGroupLabel>Assets</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {maintenanceEnabled && (
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild tooltip="Maintenance">
                          <Link href={`/${tenantSlug}/maintenance`} prefetch>
                            <Wrench className="h-4 w-4" />
                            <span>Maintenance</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )}
                    {fuelEnabled && (
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild tooltip="Fuel & Generator">
                          <Link href={`/${tenantSlug}/fuel`} prefetch>
                            <Fuel className="h-4 w-4" />
                            <span>Fuel & Generator</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )}
                    {transportEnabled && (
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild tooltip="Transport">
                          <Link href={`/${tenantSlug}/transport`} prefetch>
                            <Truck className="h-4 w-4" />
                            <span>Transport</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            )}
          </SidebarContent>
          <SidebarFooter className="border-t p-2">
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="Settings">
                  <Link href={`/${tenantSlug}/settings`} prefetch>
                    <Settings className="h-4 w-4" />
                    <span>Settings</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>
        <SidebarInset className="min-w-0 overflow-x-hidden overflow-y-auto bg-transparent">
          <header className="h-16 border-b bg-background/80 backdrop-blur-md sticky top-0 z-10 flex items-center px-6 justify-between shadow-sm">
            <div className="flex items-center gap-4">
              <SidebarTrigger />
              <Separator orientation="vertical" className="h-6" />
              <span className="text-sm font-medium text-muted-foreground hidden md:inline-block">
                Industrial Workforce System v1.0
              </span>
            </div>
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="icon" className="relative">
                <Bell className="h-5 w-5 text-muted-foreground" />
                <span className="absolute top-2 right-2 h-2 w-2 bg-red-500 rounded-full border-2 border-background" />
              </Button>
              <UserNav />
            </div>
          </header>
          <div className="min-w-0 p-8">
            {children}
          </div>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
