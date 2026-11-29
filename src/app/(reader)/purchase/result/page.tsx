import { notFound } from 'next/navigation';

import { PurchaseStatus } from '@/components/reader/purchase-status';
import { getPlatformSlug } from '@/lib/platform';

export default async function PurchaseResultPage({
  searchParams,
}: {
  searchParams: Promise<{ statusToken?: string }>;
}) {
  const [{ statusToken }, platformSlug] = await Promise.all([searchParams, getPlatformSlug()]);
  if (!statusToken || !/^[a-f0-9]{64}$/i.test(statusToken)) notFound();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PurchaseStatus platformSlug={platformSlug} statusToken={statusToken} />
    </div>
  );
}
