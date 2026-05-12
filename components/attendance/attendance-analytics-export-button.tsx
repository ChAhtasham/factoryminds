'use client';

import { useTransition } from 'react';
import { Download, Loader2 } from 'lucide-react';

import { exportAttendanceAnalyticsCsv } from '@/app/actions/attendance';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';

interface AttendanceAnalyticsExportButtonProps {
  tenantSlug: string;
  fromDate: string;
  toDate: string;
}

export function AttendanceAnalyticsExportButton({
  tenantSlug,
  fromDate,
  toDate,
}: AttendanceAnalyticsExportButtonProps) {
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const handleExport = () => {
    startTransition(async () => {
      try {
        const result = await exportAttendanceAnalyticsCsv({
          tenantSlug,
          fromDate,
          toDate,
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
            error instanceof Error
              ? error.message
              : 'Unable to export attendance analytics.',
          variant: 'destructive',
        });
      }
    });
  };

  return (
    <Button disabled={isPending} onClick={handleExport} variant="outline">
      {isPending ? (
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      ) : (
        <Download className="mr-2 h-4 w-4" />
      )}
      Export CSV
    </Button>
  );
}
