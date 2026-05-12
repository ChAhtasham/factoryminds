import Link from 'next/link';
import { format } from 'date-fns';
import { ArrowLeft, BrainCircuit, Sparkles } from 'lucide-react';

import { suggestLineAssignment } from '@/lib/ai-assignment';
import { createClient } from '@/lib/supabase';
import { getTenantBySlug } from '@/lib/tenant';
import { AssignmentFilters } from '@/components/lines/assignment-filters';
import { LineAssignmentPlanner } from '@/components/lines/line-assignment-planner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

type AssignmentPageProps = {
  params: Promise<{
    tenantSlug: string;
    lineId: string;
  }>;
  searchParams: Promise<{
    date?: string;
    shift?: string;
  }>;
};

export default async function LineAssignmentPage({
  params,
  searchParams,
}: AssignmentPageProps) {
  const supabase = await createClient();
  const { tenantSlug, lineId } = await params;
  const resolvedSearchParams = await searchParams;
  const selectedDate =
    resolvedSearchParams.date || format(new Date(), 'yyyy-MM-dd');
  const tenant = await getTenantBySlug(tenantSlug);

  if (!tenant) {
    return <div>Tenant not found</div>;
  }

  const { data: shifts } = await supabase
    .from('shifts')
    .select('*')
    .eq('tenant_id', tenant.id)
    .eq('is_active', true)
    .order('start_time');

  const selectedShiftId =
    resolvedSearchParams.shift || (shifts?.[0]?.id ? String(shifts[0].id) : null);

  const result = await suggestLineAssignment(
    tenant.id,
    lineId,
    selectedDate,
    selectedShiftId
  );

  const selectedShift =
    (shifts ?? []).find((shift) => shift.id === selectedShiftId) ?? null;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="border-primary/20 bg-primary/5 text-primary">
              <BrainCircuit className="mr-2 h-3.5 w-3.5" />
              AI line assignment engine
            </Badge>
            <Badge variant="outline">{result.line.department_name || 'Unassigned department'}</Badge>
          </div>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{result.line.name}</h1>
            <p className="text-sm text-muted-foreground">
              Ranked assignment suggestions based on skills, continuity, and fatigue risk.
            </p>
          </div>
        </div>
        <Button asChild variant="outline">
          <Link href={`/${tenantSlug}/departments/lines`}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to lines
          </Link>
        </Button>
      </div>

      <Card className="border-dashed">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Planner controls
          </CardTitle>
          <CardDescription>
            Change the date or shift to rerun the assignment suggestion.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AssignmentFilters
            date={selectedDate}
            shiftId={selectedShiftId}
            shifts={shifts ?? []}
          />
        </CardContent>
      </Card>

      <LineAssignmentPlanner
        candidatePool={result.candidate_pool}
        date={selectedDate}
        lineId={lineId}
        lineName={result.line.name}
        requiredSkills={result.line.required_skills}
        shift={selectedShift}
        shiftId={selectedShiftId}
        suggestions={result.suggestions}
        tenantSlug={tenantSlug}
      />
    </div>
  );
}
