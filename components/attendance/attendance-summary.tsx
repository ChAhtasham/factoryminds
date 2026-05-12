import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { UserCheck, UserX, Clock, UserMinus } from 'lucide-react';

interface AttendanceSummaryProps {
  presentCount: number;
  absentCount: number;
  lateCount: number;
  pendingCount: number;
}

export function AttendanceSummary({ 
  presentCount, 
  absentCount, 
  lateCount, 
  pendingCount 
}: AttendanceSummaryProps) {
  return (
    <div className="grid gap-4 md:grid-cols-4">
      <Card className="bg-green-50/50 border-green-100 shadow-sm transition-all hover:shadow-md">
        <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-green-700">Present</CardTitle>
          <UserCheck className="h-4 w-4 text-green-600" />
        </CardHeader>
        <CardContent className="p-4 pt-0">
          <div className="text-2xl font-bold text-green-900">{presentCount}</div>
          <Badge variant="secondary" className="mt-1 bg-green-200 text-green-800 hover:bg-green-200">Present</Badge>
        </CardContent>
      </Card>
      
      <Card className="bg-red-50/50 border-red-100 shadow-sm transition-all hover:shadow-md">
        <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-red-700">Absent</CardTitle>
          <UserX className="h-4 w-4 text-red-600" />
        </CardHeader>
        <CardContent className="p-4 pt-0">
          <div className="text-2xl font-bold text-red-900">{absentCount}</div>
          <Badge variant="destructive" className="mt-1">Absent</Badge>
        </CardContent>
      </Card>
      
      <Card className="bg-amber-50/50 border-amber-100 shadow-sm transition-all hover:shadow-md">
        <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-amber-700">Late Arrivals</CardTitle>
          <Clock className="h-4 w-4 text-amber-600" />
        </CardHeader>
        <CardContent className="p-4 pt-0">
          <div className="text-2xl font-bold text-amber-900">{lateCount}</div>
          <Badge variant="outline" className="mt-1 border-amber-300 text-amber-700">15m+ Delay</Badge>
        </CardContent>
      </Card>
      
      <Card className="bg-slate-50/50 border-slate-100 shadow-sm transition-all hover:shadow-md">
        <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-700">Not Checked In</CardTitle>
          <UserMinus className="h-4 w-4 text-slate-600" />
        </CardHeader>
        <CardContent className="p-4 pt-0">
          <div className="text-2xl font-bold text-slate-900">{pendingCount}</div>
          <Badge variant="outline" className="mt-1 font-medium">Pending</Badge>
        </CardContent>
      </Card>
    </div>
  );
}
