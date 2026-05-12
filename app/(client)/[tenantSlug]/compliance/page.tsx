import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, ShieldAlert, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function CompliancePage() {
  const records = [
    { id: '1', title: 'ISO 9001 Certification', type: 'certification', status: 'valid', expiry: '2025-12-31' },
    { id: '2', title: 'Fire Safety Audit', type: 'audit', status: 'pending', expiry: '2024-06-15' },
    { id: '3', title: 'Forklift Training - Group A', type: 'training', status: 'expired', expiry: '2024-04-01' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight">Compliance</h1>
        <Button>
          <FileText className="mr-2 h-4 w-4" />
          Upload Document
        </Button>
      </div>

      <div className="rounded-md border bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Expiry Date</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {records.map((record) => (
              <TableRow key={record.id}>
                <TableCell className="font-medium flex items-center space-x-2">
                  {record.status === 'valid' ? (
                    <ShieldCheck className="h-4 w-4 text-green-500" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-amber-500" />
                  )}
                  <span>{record.title}</span>
                </TableCell>
                <TableCell className="capitalize">{record.type}</TableCell>
                <TableCell>
                  <Badge variant={
                    record.status === 'valid' ? 'default' : 
                    record.status === 'pending' ? 'secondary' : 'destructive'
                  }>
                    {record.status}
                  </Badge>
                </TableCell>
                <TableCell>{record.expiry}</TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm">View</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
