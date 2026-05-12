import { createClient } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import {
  Search,
  Filter,
  Download,
  MoreHorizontal,
  UserPlus,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Link from 'next/link';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { WorkerForm } from '@/components/workers/worker-form';
import { getTenantBySlug } from '@/lib/tenant';

type WorkersPageProps = {
  params: Promise<{
    tenantSlug: string;
  }>;
};

type Worker = {
  id: string;
  full_name: string;
  employee_id: string;
  photo_url?: string | null;
  designation?: string | null;
  status?: string | null;
  departments?: DepartmentRelation;
};

type DepartmentRelation =
  | {
      name: string | null;
    }
  | Array<{
      name: string | null;
    }>
  | null;

function takeDepartmentName(department: DepartmentRelation | undefined) {
  if (Array.isArray(department)) {
    return department[0]?.name ?? null;
  }

  return department?.name ?? null;
}

export default async function WorkersPage({ params }: WorkersPageProps) {
  const { tenantSlug } = await params;

  const supabase = await createClient();
  const tenant = await getTenantBySlug(tenantSlug);

  if (!tenant) {
    return <div>Tenant not found</div>;
  }

  const { data: workers, error: workersError } = await supabase
    .from('workers')
    .select(
      'id, full_name, employee_id, photo_url, designation, status, departments(name)'
    )
    .eq('tenant_id', tenant.id)
    .order('created_at', { ascending: false });

  if (workersError) {
    return <div>Failed to load workers.</div>;
  }

  const workerList = (workers ?? []) as unknown as Worker[];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Workforce Management
          </h1>
          <p className="text-muted-foreground">
            Manage and track your industrial personnel.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm">
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>

          <Sheet>
            <SheetTrigger asChild>
              <Button size="sm">
                <UserPlus className="mr-2 h-4 w-4" />
                Add Worker
              </Button>
            </SheetTrigger>

            <SheetContent className="overflow-y-auto sm:max-w-xl">
              <SheetHeader>
                <SheetTitle>Add New Worker</SheetTitle>
                <SheetDescription>
                  Enter personal and professional details for the new employee.
                </SheetDescription>
              </SheetHeader>

              <div className="mt-6">
                <WorkerForm tenantId={tenant.id} tenantSlug={tenantSlug} />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-lg border bg-card p-4 shadow-sm md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, ID, or RFID..."
            className="border-none bg-muted/20 pl-8 focus-visible:ring-1"
          />
        </div>

        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" className="h-9">
            <Filter className="mr-2 h-4 w-4" />
            Filter
          </Button>

          <Badge variant="secondary" className="h-9 rounded-md px-3 font-normal">
            Total: {workerList.length} Workers
          </Badge>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow>
              <TableHead className="w-[80px]">Photo</TableHead>
              <TableHead>Name / Employee ID</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Designation</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {workerList.map((worker) => (
              <TableRow
                key={worker.id}
                className="transition-colors hover:bg-muted/30"
              >
                <TableCell>
                  <Avatar className="h-10 w-10 border shadow-sm">
                    <AvatarImage src={worker.photo_url ?? ''} />
                    <AvatarFallback>
                      {(worker.full_name || 'NA').substring(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </TableCell>

                <TableCell>
                  <div className="flex flex-col">
                    <span className="font-bold">{worker.full_name}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {worker.employee_id}
                    </span>
                  </div>
                </TableCell>

                <TableCell>
                  <Badge
                    variant="outline"
                    className="border-blue-200 bg-blue-50 font-medium text-blue-600"
                  >
                    {takeDepartmentName(worker.departments) ?? 'Unassigned'}
                  </Badge>
                </TableCell>

                <TableCell className="text-sm text-muted-foreground">
                  {worker.designation ?? 'Worker'}
                </TableCell>

                <TableCell>
                  <Badge
                    variant={worker.status === 'active' ? 'default' : 'secondary'}
                  >
                    {worker.status ?? 'active'}
                  </Badge>
                </TableCell>

                <TableCell className="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>

                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuLabel>Actions</DropdownMenuLabel>
                      <DropdownMenuSeparator />

                      <DropdownMenuItem asChild>
                        <Link href={`/${tenantSlug}/workers/${worker.id}`}>
                          View Profile
                        </Link>
                      </DropdownMenuItem>

                      <DropdownMenuItem>Edit Details</DropdownMenuItem>
                      <DropdownMenuItem>Print RFID Tag</DropdownMenuItem>

                      <DropdownMenuSeparator />

                      <DropdownMenuItem className="text-destructive">
                        Deactivate
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}

            {workerList.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="h-32 text-center text-muted-foreground"
                >
                  No workers found. Add your first worker to get started.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
