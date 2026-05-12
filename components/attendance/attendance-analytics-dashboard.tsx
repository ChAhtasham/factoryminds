'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingDown, TrendingUp } from 'lucide-react';

import type {
  DepartmentAttendanceRateRow,
  LateArrivalPatternRow,
  TopAbsentWorkerRow,
  WorkerAttendanceScoreRow,
} from '@/lib/attendance';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface AttendanceAnalyticsDashboardProps {
  rangeLabel: string;
  departmentRates: DepartmentAttendanceRateRow[];
  topAbsentWorkers: TopAbsentWorkerRow[];
  latePatterns: LateArrivalPatternRow[];
  workerScores: WorkerAttendanceScoreRow[];
}

export function AttendanceAnalyticsDashboard({
  rangeLabel,
  departmentRates,
  topAbsentWorkers,
  latePatterns,
  workerScores,
}: AttendanceAnalyticsDashboardProps) {
  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Monthly attendance rate by department</CardTitle>
            <CardDescription>{rangeLabel}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={departmentRates}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="department_name" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} domain={[0, 100]} />
                  <Tooltip />
                  <Legend />
                  <Bar
                    dataKey="attendance_rate"
                    name="Attendance %"
                    fill="#15803d"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="absence_rate"
                    name="Absence %"
                    fill="#dc2626"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Late arrival patterns by day of week</CardTitle>
            <CardDescription>
              Check-ins recorded 15 or more minutes after shift start.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={latePatterns}>
                  <defs>
                    <linearGradient id="latePatternFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day_of_week" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="late_count"
                    name="Late arrivals"
                    stroke="#f59e0b"
                    fill="url(#latePatternFill)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Top 10 most absent workers</CardTitle>
          <CardDescription>
            Ranked by missed workdays during the selected month.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Worker</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Absent days</TableHead>
                <TableHead>Attendance score</TableHead>
                <TableHead>Trend</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {topAbsentWorkers.map((worker) => (
                <TableRow key={worker.worker_id}>
                  <TableCell>
                    <div>
                      <p className="font-medium">{worker.worker_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {worker.employee_id}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>{worker.department_name ?? 'Unassigned'}</TableCell>
                  <TableCell>{worker.absent_days}</TableCell>
                  <TableCell>{worker.attendance_score}%</TableCell>
                  <TableCell>
                    {worker.trend_delta > 0 ? (
                      <Badge
                        variant="outline"
                        className="border-emerald-200 bg-emerald-50 text-emerald-700"
                      >
                        <TrendingUp className="mr-1 h-3 w-3" />
                        Improving
                      </Badge>
                    ) : worker.trend_delta < 0 ? (
                      <Badge
                        variant="outline"
                        className="border-red-200 bg-red-50 text-red-700"
                      >
                        <TrendingDown className="mr-1 h-3 w-3" />
                        Worsening
                      </Badge>
                    ) : (
                      <Badge variant="outline">Stable</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {topAbsentWorkers.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-10 text-center text-muted-foreground"
                  >
                    No absenteeism data is available for this month yet.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Individual worker attendance score</CardTitle>
          <CardDescription>
            Present days divided by working days for the current month.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Worker</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Present days</TableHead>
                <TableHead>Working days</TableHead>
                <TableHead>Score</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {workerScores.map((worker) => (
                <TableRow key={worker.worker_id}>
                  <TableCell>
                    <div>
                      <p className="font-medium">{worker.worker_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {worker.employee_id}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>{worker.department_name ?? 'Unassigned'}</TableCell>
                  <TableCell>{worker.present_days}</TableCell>
                  <TableCell>{worker.working_days}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="h-2 w-28 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Math.min(worker.attendance_score, 100)}%` }}
                        />
                      </div>
                      <span className="text-sm font-medium">
                        {worker.attendance_score}%
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {workerScores.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-10 text-center text-muted-foreground"
                  >
                    No worker score data is available for this month yet.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
