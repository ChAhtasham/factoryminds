import { SidebarProvider, Sidebar, SidebarContent, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarGroup, SidebarGroupLabel, SidebarGroupContent, SidebarTrigger } from '@/components/ui/sidebar';
import { LayoutDashboard, Users, LogOut } from 'lucide-react';
import Link from 'next/link';
import { RoutePrefetch } from '@/components/shared/route-prefetch';
import { UserNav } from '@/components/shared/user-nav';
import { requireSuperadmin } from '@/lib/auth';

export default async function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireSuperadmin();

  return (
    <SidebarProvider>
      <RoutePrefetch
        routes={[
          '/superadmin/dashboard',
          '/superadmin/clients',
          '/superadmin/clients/new',
        ]}
      />
      <div className="flex min-h-screen w-full min-w-0">
        <Sidebar>
          <SidebarHeader className="p-4 border-b">
            <h2 className="text-xl font-bold">FactoryMind</h2>
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Super Admin</p>
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Management</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild>
                      <Link href="/superadmin/dashboard" prefetch>
                        <LayoutDashboard className="mr-2 h-4 w-4" />
                        <span>Dashboard</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild>
                      <Link href="/superadmin/clients" prefetch>
                        <Users className="mr-2 h-4 w-4" />
                        <span>Clients</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <div className="mt-auto p-4 border-t">
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild>
                  <Link href="/login">
                    <LogOut className="mr-2 h-4 w-4" />
                    <span>Logout</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </div>
        </Sidebar>
        <SidebarInset className="min-w-0 overflow-x-hidden overflow-y-auto bg-muted/30">
          <header className="h-16 border-b bg-background flex items-center px-6 justify-between">
            <div className="flex items-center">
              <SidebarTrigger />
              <div className="ml-4 font-medium">Super Admin Portal</div>
            </div>
            <UserNav />
          </header>
          <div className="min-w-0 p-6">
            {children}
          </div>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
