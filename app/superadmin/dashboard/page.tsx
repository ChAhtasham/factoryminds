'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Building2, Users, AlertCircle, TrendingUp, DollarSign, Activity } from 'lucide-react';
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const growthData = [
  { name: 'Jan', clients: 4, revenue: 400 },
  { name: 'Feb', clients: 5, revenue: 500 },
  { name: 'Mar', clients: 8, revenue: 800 },
  { name: 'Apr', clients: 10, revenue: 1100 },
  { name: 'May', clients: 12, revenue: 1400 },
];

const sectorData = [
  { name: 'Textile', value: 400, color: '#0ea5e9' },
  { name: 'Automotive', value: 300, color: '#f59e0b' },
  { name: 'Electronics', value: 300, color: '#10b981' },
  { name: 'Pharma', value: 200, color: '#8b5cf6' },
];

export default function SuperAdminDashboard() {
  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Platform Intelligence</h1>
        <p className="text-muted-foreground">Global monitoring and infrastructure management.</p>
      </div>
      
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-l-4 border-l-blue-500 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium uppercase text-muted-foreground">Total Clients</CardTitle>
            <Building2 className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">12</div>
            <div className="flex items-center text-xs text-green-500 mt-1 font-medium">
              <TrendingUp className="h-3 w-3 mr-1" />
              +15% from last month
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-amber-500 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium uppercase text-muted-foreground">Total Workers</CardTitle>
            <Users className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">2,840</div>
            <div className="text-xs text-muted-foreground mt-1">Across all tenants</div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-green-500 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium uppercase text-muted-foreground">Monthly Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">$14,200</div>
            <div className="flex items-center text-xs text-green-500 mt-1 font-medium">
              <TrendingUp className="h-3 w-3 mr-1" />
              +22% from Q1
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-purple-500 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium uppercase text-muted-foreground">System Health</CardTitle>
            <Activity className="h-4 w-4 text-purple-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">99.98%</div>
            <div className="text-xs text-muted-foreground mt-1">Uptime (Last 30 days)</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-4 shadow-md bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>Platform Growth</CardTitle>
            <CardDescription>New client acquisitions and revenue trends</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[350px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={growthData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                  <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="revenue" 
                    stroke="#0ea5e9" 
                    strokeWidth={3} 
                    dot={{r: 4, fill: '#0ea5e9', strokeWidth: 2}}
                    activeDot={{r: 6, strokeWidth: 0}}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="clients" 
                    stroke="#f59e0b" 
                    strokeWidth={3}
                    dot={{r: 4, fill: '#f59e0b', strokeWidth: 2}}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="col-span-3 shadow-md bg-card/50 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>Client Industry Split</CardTitle>
            <CardDescription>Distribution of tenants by sector</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={sectorData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {sectorData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2 mt-4">
              {sectorData.map((item) => (
                <div key={item.name} className="flex items-center justify-between text-sm">
                  <div className="flex items-center">
                    <div className="h-3 w-3 rounded-full mr-2" style={{backgroundColor: item.color}} />
                    <span>{item.name}</span>
                  </div>
                  <span className="font-bold">{item.value} units</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-md">
        <CardHeader>
          <CardTitle>Critical Platform Alerts</CardTitle>
          <CardDescription>Infrastucture and billing notifications</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex items-start space-x-4 p-4 bg-red-50 border-l-4 border-red-500 rounded-r-lg">
              <AlertCircle className="h-5 w-5 text-red-600 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-red-900">Database Connection Spike</p>
                <p className="text-xs text-red-700">Acme Corp tenant is experiencing high connection concurrency. Automatic scaling triggered.</p>
              </div>
              <span className="ml-auto text-xs font-medium text-red-600">2 mins ago</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
