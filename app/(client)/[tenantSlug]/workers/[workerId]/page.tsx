import { createClient } from '@/lib/supabase';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { 
  Briefcase, Calendar, MapPin, Phone, 
  Award, ArrowLeft,
  CheckCircle2, TrendingUp
} from 'lucide-react';
import Link from 'next/link';
import { Progress } from '@/components/ui/progress';

export default async function WorkerDetailPage({ 
  params 
}: { 
  params: Promise<{ tenantSlug: string; workerId: string }> 
}) {
  const supabase = await createClient();
  const { tenantSlug, workerId } = await params;
  
  const { data: worker } = await supabase
    .from('workers')
    .select('*, departments(name)')
    .eq('id', workerId)
    .single();

  if (!worker) return <div>Worker not found</div>;

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-6">
          <Button variant="ghost" size="icon" asChild className="rounded-full">
            <Link href={`/${tenantSlug}/workers`}>
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <Avatar className="h-24 w-24 border-4 border-background shadow-xl">
            <AvatarImage src={worker.photo_url || ''} />
            <AvatarFallback className="text-2xl font-bold">{worker.full_name.substring(0, 2).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold">{worker.full_name}</h1>
              <Badge variant="default" className="bg-green-500">{worker.status}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-muted-foreground font-medium">
              <span className="flex items-center"><Briefcase className="mr-1.5 h-4 w-4" /> {worker.designation}</span>
              <span className="flex items-center"><MapPin className="mr-1.5 h-4 w-4" /> {worker.departments?.name}</span>
              <span className="flex items-center"><Calendar className="mr-1.5 h-4 w-4" /> Joined {new Date(worker.date_joined).toLocaleDateString()}</span>
              <span className="text-mono uppercase bg-muted px-2 py-0.5 rounded text-[10px]">ID: {worker.employee_id}</span>
            </div>
          </div>
        </div>
        <div className="flex gap-3">
          <Button variant="outline">Message</Button>
          <Button>Edit Profile</Button>
        </div>
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="bg-muted/50 p-1">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="skills">Skills & Expertise</TabsTrigger>
          <TabsTrigger value="attendance">Attendance History</TabsTrigger>
          <TabsTrigger value="training">Training & Certs</TabsTrigger>
          <TabsTrigger value="tasks">Assigned Tasks</TabsTrigger>
        </TabsList>
        
        <TabsContent value="overview" className="mt-6 space-y-6">
          <div className="grid gap-6 md:grid-cols-3">
            <Card className="shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg font-bold">Personal Info</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider">CNIC / ID</p>
                  <p className="font-medium">{worker.cnic || 'Not provided'}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider">Phone Number</p>
                  <p className="font-medium flex items-center"><Phone className="mr-2 h-4 w-4 text-blue-500" /> {worker.phone || 'Not provided'}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider">Employment Type</p>
                  <Badge variant="outline" className="capitalize">{worker.employment_type}</Badge>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-sm md:col-span-2">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg font-bold">Performance Snapshot</CardTitle>
                <CardDescription>Metrics from the last 30 days</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-6 md:grid-cols-3">
                <div className="p-4 rounded-lg bg-green-50 border border-green-100 flex flex-col items-center justify-center text-center">
                  <CheckCircle2 className="h-6 w-6 text-green-600 mb-2" />
                  <span className="text-2xl font-bold text-green-900">98%</span>
                  <span className="text-[10px] uppercase font-bold text-green-600">Attendance</span>
                </div>
                <div className="p-4 rounded-lg bg-blue-50 border border-blue-100 flex flex-col items-center justify-center text-center">
                  <TrendingUp className="h-6 w-6 text-blue-600 mb-2" />
                  <span className="text-2xl font-bold text-blue-900">12</span>
                  <span className="text-[10px] uppercase font-bold text-blue-600">Tasks Completed</span>
                </div>
                <div className="p-4 rounded-lg bg-amber-50 border border-amber-100 flex flex-col items-center justify-center text-center">
                  <Award className="h-6 w-6 text-amber-600 mb-2" />
                  <span className="text-2xl font-bold text-amber-900">Level 4</span>
                  <span className="text-[10px] uppercase font-bold text-amber-600">Skill Rating</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="skills" className="mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Skills Inventory</CardTitle>
                <CardDescription>Verified technical competencies</CardDescription>
              </div>
              <Button size="sm">Add Skill</Button>
            </CardHeader>
            <CardContent className="space-y-6">
              {[
                { name: 'Assembly Line Operation', level: 90, verified: true },
                { name: 'Quality Inspection', level: 75, verified: true },
                { name: 'Machine Maintenance', level: 40, verified: false },
              ].map((skill) => (
                <div key={skill.name} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{skill.name}</span>
                      {skill.verified && <CheckCircle2 className="h-3 w-3 text-green-500" />}
                    </div>
                    <span className="text-xs text-muted-foreground">{skill.level}% Proficiency</span>
                  </div>
                  <Progress value={skill.level} className="h-2" />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="attendance" className="mt-6">
           <Card>
            <CardHeader>
              <CardTitle>Attendance History</CardTitle>
              <CardDescription>Daily check-in and check-out logs</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-48 flex items-center justify-center border-2 border-dashed rounded-lg bg-muted/20 text-muted-foreground text-sm">
                Attendance Heatmap & Calendar View Visualization
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
