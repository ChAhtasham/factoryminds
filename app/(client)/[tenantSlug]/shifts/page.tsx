import { redirect } from 'next/navigation';

export default async function ShiftsRedirectPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  redirect(`/${tenantSlug}/departments?tab=shifts`);
}
