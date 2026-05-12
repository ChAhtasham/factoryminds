import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { RfidApiKeyPanel } from '@/components/attendance/rfid-api-key-panel';
import { getTenantBySlug } from '@/lib/tenant';

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const tenant = await getTenantBySlug(tenantSlug);

  if (!tenant) {
    return <div>Tenant not found</div>;
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">
          Manage your organization settings and attendance integrations.
        </p>
      </div>

      <Separator />

      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Organization profile</CardTitle>
            <CardDescription>
              View your tenant identity and branding details.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Organization name</Label>
                <Input id="name" defaultValue={tenant.name} disabled />
              </div>
              <div className="space-y-2">
                <Label htmlFor="slug">Slug</Label>
                <Input id="slug" defaultValue={tenant.slug} disabled />
              </div>
            </div>
            <Button disabled>Profile editing coming soon</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Shift configuration</CardTitle>
            <CardDescription>
              Shift definitions drive late-arrival tracking and RFID attendance
              classification.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button disabled>Shift management coming soon</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>RFID webhook access</CardTitle>
            <CardDescription>
              Generate the bearer token used by RFID readers to call
              `/api/attendance/rfid`.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RfidApiKeyPanel
              tenantSlug={tenantSlug}
              currentKey={tenant.settings?.rfid_api_key ?? null}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
