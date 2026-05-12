'use client';

import { useTransition } from 'react';
import { Download, Loader2 } from 'lucide-react';

import { exportAttendanceCsv } from '@/app/actions/attendance';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';

interface AttendanceExportButtonProps {
  tenantSlug: string;
  date: string;
  departmentId?: string | null;
  shiftId?: string | null;
  className?: string;
}

export function AttendanceExportButton({
  tenantSlug,
  date,
  departmentId,
  shiftId,
  className,
}: AttendanceExportButtonProps) {
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const handleDownload = () => {
    startTransition(async () => {
      try {
        const result = await exportAttendanceCsv({
          tenantSlug,
          date,
          departmentId: departmentId ?? null,
          shiftId: shiftId ?? null,
        });

        const blob = new Blob([result.csv], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const anchor = document.createElement('a');

        anchor.href = url;
        anchor.download = result.filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();

        window.URL.revokeObjectURL(url);
      } catch (error) {
        toast({
          title: 'Export failed',
          description:
            error instanceof Error ? error.message : 'Unable to export attendance.',
          variant: 'destructive',
        });
      }
    });
  };

  return (
    <Button
      className={className}
      disabled={isPending}
      onClick={handleDownload}
      variant="outline"
    >
      {isPending ? (
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      ) : (
        <Download className="mr-2 h-4 w-4" />
      )}
      Export CSV
    </Button>
  );
}
