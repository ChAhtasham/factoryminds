import { GitBranch, Users } from 'lucide-react';

import { countDepartmentDescendants, type DepartmentTreeNode } from '@/lib/workforce';
import type { Department } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { DepartmentFormSheet } from '@/components/departments/department-form-sheet';

interface DepartmentOrgChartProps {
  tenantSlug: string;
  departments: Department[];
  roots: DepartmentTreeNode[];
  headCounts: Record<string, number>;
}

export function DepartmentOrgChart({
  tenantSlug,
  departments,
  roots,
  headCounts,
}: DepartmentOrgChartProps) {
  if (!roots.length) {
    return (
      <div className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">
        No departments have been created yet.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {roots.map((root) => (
        <DepartmentTreeBranch
          key={root.id}
          departments={departments}
          headCounts={headCounts}
          node={root}
          tenantSlug={tenantSlug}
        />
      ))}
    </div>
  );
}

function DepartmentTreeBranch({
  tenantSlug,
  node,
  departments,
  headCounts,
}: {
  tenantSlug: string;
  node: DepartmentTreeNode;
  departments: Department[];
  headCounts: Record<string, number>;
}) {
  const descendantCount = countDepartmentDescendants(node.id, departments);

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden border-l-4 border-l-primary/70 shadow-sm">
        <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold">{node.name}</h3>
              <Badge variant="outline" className="capitalize">
                {node.type}
              </Badge>
              <Badge
                variant={node.is_active ? 'secondary' : 'outline'}
                className={node.is_active ? 'bg-emerald-100 text-emerald-700' : ''}
              >
                {node.is_active ? 'Active' : 'Inactive'}
              </Badge>
            </div>
            <p className="max-w-2xl text-sm text-muted-foreground">
              {node.description || 'No department description provided.'}
            </p>
            <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4" />
                {headCounts[node.id] ?? 0} workers
              </span>
              <span className="inline-flex items-center gap-1.5">
                <GitBranch className="h-4 w-4" />
                {descendantCount} sub-departments
              </span>
            </div>
          </div>
          <DepartmentFormSheet
            department={node}
            departments={departments}
            tenantSlug={tenantSlug}
          />
        </CardContent>
      </Card>

      {node.children.length ? (
        <div className="ml-4 border-l border-dashed border-muted pl-6">
          <div className="space-y-4">
            {node.children.map((child) => (
              <DepartmentTreeBranch
                key={child.id}
                departments={departments}
                headCounts={headCounts}
                node={child}
                tenantSlug={tenantSlug}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
