import { MyPurchases, MyPurchasesHeader } from '@/components/reader/my-purchases';
import { getPlatformSlug } from '@/lib/platform';

export default async function MyPurchasesPage() {
  const platformSlug = await getPlatformSlug();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <MyPurchasesHeader />
      <MyPurchases platformSlug={platformSlug} />
    </div>
  );
}
