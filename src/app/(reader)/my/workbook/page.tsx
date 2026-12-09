import { MyWorkbook } from '@/components/reader/my-workbook';
import { getPlatformSlug } from '@/lib/platform';

export const metadata = { title: 'Workbook Saya', robots: { index: false, follow: false } };

/** Workbook pembaca (konten edukasi fase 3): semua isian blok interaktif, per Book & Chapter. */
export default async function MyWorkbookPage() {
  const platformSlug = await getPlatformSlug();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <MyWorkbook platformSlug={platformSlug} />
    </div>
  );
}
