import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { PurchaseOffers } from '@/components/reader/purchase-offers';
import { ScopeBookList } from '@/components/reader/scope-book-list';
import { getPlatformSlug } from '@/lib/platform';
import { getPlatformConfig, publicFetch } from '@/lib/public-api';
import { buildSocialMetadata, resolveSeoTemplates } from '@/lib/seo';
import type { SeriesPublicDetailDto } from '@/lib/public-types';

interface SeriesPageProps {
  params: Promise<{ seriesId: string }>;
}

export async function generateMetadata({ params }: SeriesPageProps): Promise<Metadata> {
  const { seriesId } = await params;
  const platformSlug = await getPlatformSlug();
  const [config, series] = await Promise.all([
    getPlatformConfig(platformSlug),
    publicFetch<SeriesPublicDetailDto>(`/public/platforms/${platformSlug}/series/${seriesId}`),
  ]);

  if (!series) {
    return { title: `Series tidak ditemukan — ${config.nama}` };
  }

  const seo = resolveSeoTemplates(
    [
      { h1: series.nama, title: series.nama, description: `Lihat semua cerita dalam series ${series.nama}.`, ogType: 'book', prefix: config.seoPrefix, suffix: config.seoSuffix },
      { h1: config.seoDefaultH1, title: config.seoDefaultTitle, description: config.seoDefaultDescription, ogTitle: config.seoDefaultOgTitle, ogDescription: config.seoDefaultOgDescription, ogType: config.seoDefaultOgType, prefix: config.seoPrefix, suffix: config.seoSuffix },
    ],
    { title: series.nama, platform: config.nama, author: config.nama },
    { title: `${series.nama} — ${config.nama}`, description: `Lihat semua cerita dalam series ${series.nama}.`, h1: series.nama, ogType: 'book' },
  );

  return {
    title: seo.title,
    description: seo.description,
    alternates: { canonical: `/series/${series.id}` },
    ...buildSocialMetadata({
      title: seo.ogTitle,
      description: seo.ogDescription,
      type: seo.ogType,
    }),
  };
}

export default async function SeriesPublicPage({ params }: SeriesPageProps) {
  const { seriesId } = await params;
  const platformSlug = await getPlatformSlug();
  const [config, series] = await Promise.all([
    getPlatformConfig(platformSlug),
    publicFetch<SeriesPublicDetailDto>(`/public/platforms/${platformSlug}/series/${seriesId}`),
  ]);

  if (!series) {
    notFound();
  }

  const pageSeo = resolveSeoTemplates(
    [
      { h1: series.nama, prefix: config.seoPrefix, suffix: config.seoSuffix },
      { h1: config.seoDefaultH1, prefix: config.seoPrefix, suffix: config.seoSuffix },
    ],
    { title: series.nama, platform: config.nama, author: config.nama },
    { title: series.nama, description: `Lihat semua cerita dalam series ${series.nama}.`, h1: series.nama, ogType: 'book' },
  );

  return (
    <div>
      <div className="border-b border-[var(--reader-border)] bg-[var(--reader-surface)]">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-start sm:justify-between sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[var(--reader-muted)]">Series</p>
            <h1
              className="mt-2 text-2xl font-semibold text-[var(--reader-foreground)] sm:text-3xl"
              style={{ fontFamily: 'var(--font-source-serif)' }}
            >
              {pageSeo.h1}
            </h1>
            <p className="mt-2 text-sm text-[var(--reader-muted)]">
              {series.books.length} cerita dalam series ini.
            </p>
          </div>
          <div className="shrink-0">
            <PurchaseOffers platformSlug={platformSlug} seriesId={series.id} variant="inline" />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <ScopeBookList
          scope={{ type: 'series', id: series.id }}
          platformSlug={platformSlug}
          books={series.books}
          unavailableBookCount={series.unavailableBookCount ?? 0}
          emptyText="Belum ada cerita yang masuk ke series ini."
          unavailableText="Series ini sedang tidak tersedia."
          showRating={config.enableRating}
          showLike={config.enableLike}
          showComment={config.enableComment}
        />
      </div>
    </div>
  );
}
