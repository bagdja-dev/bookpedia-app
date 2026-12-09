import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';

import { getPlatformSlug } from '@/lib/platform';
import { extractChapterSections } from '@/lib/chapter-sections';
import { authedFetch, getPlatformConfig, publicFetch } from '@/lib/public-api';
import { getSession } from '@/lib/session';
import { buildSocialMetadata } from '@/lib/seo';
import type { BookCatalogDto, BookDetailDto, ChapterPreviewDto, ChapterReadDto, SeriesPublicDetailDto, SimilarBooksResponse } from '@/lib/public-types';
import { HighlightableChapter } from '@/components/highlightable-chapter';
import { ReadingProgressTracker } from '@/components/reading-progress-tracker';
import { ChapterViewTracker } from '@/components/reader/chapter-view-tracker';
import { ChapterRatingWidget } from '@/components/reader/chapter-rating-widget';
import { StarRatingDisplay } from '@/components/reader/star-rating-display';
import { ChapterEngagementBar } from '@/components/reader/chapter-engagement-bar';
import { AdSlot } from '@/components/reader/ad-slot';
import { DonationCallout } from '@/components/reader/donation-callout';

interface ChapterPageProps {
  params: Promise<{ slug: string; orderIndex: string }>;
}

export async function generateMetadata({ params }: ChapterPageProps): Promise<Metadata> {
  const { slug, orderIndex } = await params;
  const platformSlug = await getPlatformSlug();
  // Metadata dari endpoint PREVIEW (paragraf pertama saja) — isi Chapter utuh tidak
  // dibutuhkan di sini dan untuk Chapter terkunci memang tidak boleh diambil tanpa login.
  const [config, chapter] = await Promise.all([
    getPlatformConfig(platformSlug),
    publicFetch<ChapterPreviewDto>(`/public/platforms/${platformSlug}/books/${slug}/chapters/${orderIndex}/preview`, { fresh: true }),
  ]);
  if (!chapter) {
    return { title: `Chapter tidak ditemukan — ${config.nama}` };
  }
  const title = `${chapter.judul} — ${chapter.book.judul} — ${config.nama}`;
  const description = chapter.excerpt || `Baca ${chapter.judul} dari ${chapter.book.judul} di ${config.nama}.`;
  return {
    title,
    description,
    alternates: { canonical: `/book/${chapter.book.slug}/chapter/${chapter.orderIndex}` },
    ...buildSocialMetadata({ title, description, imageUrl: chapter.book.coverUrl }),
  };
}

// Kolom teks baca — max-width dibatasi (~680px, ekuivalen 65-75
// karakter/baris pada font serif ukuran ini), font serif jadi hero, line-
// height lega. TIDAK ada toolbar tema/ukuran font/highlight — itu Fase 3.
//
// Guard login (disepakati 9 Sep 2026, direvisi Fase 5/14 Sep 2026 — SEO):
// katalog/detail Book/Library tetap publik (discovery & SEO). KONTEN chapter
// (halaman ini) wajib login KECUALI Chapter ini termasuk "Maximum Free
// Chapter" efektif Platform/Book (`chapter.isFree`, dihitung backend — lihat
// plan/bookpedia/overview.md §11). Chapter gratis dirender penuh TANPA cek
// session sama sekali, termasuk untuk crawler (tidak dibedakan bot/manusia,
// sengaja, supaya tidak dianggap cloaking oleh search engine). Chapter
// dicek server-side via cookie `ns_token` (httpOnly, lihat lib/session.ts)
// SEBELUM fetch konten kalau memang perlu, supaya tidak ada flash konten ke
// pengunjung yang belum login (beda dari pola client-side redirect di
// reader-auth-nav.tsx).
//
// Share Chapter (10 Okt 2026): pengunjung tanpa login pada Chapter terkunci (termasuk
// crawler) diarahkan ke halaman PREVIEW (/preview — paragraf pertama + tombol login),
// bukan langsung ke /auth/login, supaya tetap ada halaman yang bisa diindeks. Isi Chapter
// terkunci diambil dengan token pembaca; API menolak (401) tanpa token yang valid.
export default async function ChapterPage({ params }: ChapterPageProps) {
  const { slug, orderIndex } = await params;
  const chapterPath = `/book/${slug}/chapter/${orderIndex}`;
  const platformSlug = await getPlatformSlug();
  const apiPath = `/public/platforms/${platformSlug}/books/${slug}/chapters/${orderIndex}`;

  const [config, preview, publicBookDetail] = await Promise.all([
    getPlatformConfig(platformSlug),
    publicFetch<ChapterPreviewDto>(`${apiPath}/preview`, { fresh: true }),
    publicFetch<BookDetailDto>(`/public/platforms/${platformSlug}/books/${slug}`),
  ]);

  let chapter: ChapterReadDto | null;
  let bookDetail = publicBookDetail;
  if (preview?.isFree) {
    chapter = await publicFetch<ChapterReadDto>(apiPath, { fresh: true });
  } else {
    const { token } = await getSession();
    if (!token) {
      if (!preview) notFound();
      redirect(`${chapterPath}/preview`);
    }
    const result = await authedFetch<ChapterReadDto>(apiPath, token);
    if (result.status === 401) {
      // Token kedaluwarsa/tidak valid — login ulang lalu kembali ke Chapter ini.
      redirect(`/auth/login?next=${encodeURIComponent(chapterPath)}`);
    }
    if (result.status === 403 && preview) {
      // Book berbayar & pembaca belum punya akses (PAYMENT_REQUIRED).
      redirect(`${chapterPath}/preview?paywall=1`);
    }
    chapter = result.data;
    // Book diturunkan karena monetisasi dimatikan: hanya pembeli yang bisa
    // membuka (preview & detail publik 404) — ambil detail dengan token.
    if (!preview && chapter && !bookDetail) {
      bookDetail = (await authedFetch<BookDetailDto>(`/public/platforms/${platformSlug}/books/${slug}`, token)).data;
    }
  }

  if (!chapter) {
    notFound();
  }

  // Konten edukasi fase 2: daftar bagian (H2) & referensi Chapter.
  const sections = extractChapterSections(chapter.konten);
  const references = chapter.references ?? [];

  // Load books from the same series or collection/library
  let collectionBooks: BookCatalogDto[] = [];
  let collectionTitle = '';
  let isSeries = false;

  if (bookDetail?.series?.id) {
    const seriesData = await publicFetch<SeriesPublicDetailDto>(
      `/public/platforms/${platformSlug}/series/${bookDetail.series.id}`
    );
    if (seriesData) {
      collectionBooks = seriesData.books;
      collectionTitle = seriesData.nama;
      isSeries = true;
    }
  }

  if (collectionBooks.length === 0 && bookDetail) {
    const similar = await publicFetch<SimilarBooksResponse>(
      `/public/platforms/${platformSlug}/books/${slug}/similar`
    );
    if (similar) {
      collectionBooks = [...(similar.related ?? []), ...(similar.others ?? [])];
      collectionTitle = bookDetail.library?.nama ? `Koleksi ${bookDetail.library.nama}` : 'Koleksi Terkait';
    }
  }

  return (
    // Area baca: latar & warna teks bisa beda dari halaman lain (Platform Settings → Warna).
    <div className="min-h-screen bg-[var(--reader-reading-bg,transparent)] [--reader-foreground:var(--reader-reading-text,var(--reader-foreground-base))]">
    <div className="mx-auto max-w-[680px] px-4 py-8 pb-28 sm:px-6">
      <ReadingProgressTracker bookId={chapter.book.id} chapterId={chapter.id} />
      <ChapterViewTracker platformSlug={platformSlug} bookSlug={slug} orderIndex={chapter.orderIndex} />
      <ChapterEngagementBar
        chapterId={chapter.id}
        platformSlug={platformSlug}
        bookSlug={slug}
        bookTitle={chapter.book.judul}
        orderIndex={chapter.orderIndex}
        initialLikeCount={chapter.likeCount ?? 0}
        initialCommentCount={chapter.commentCount ?? 0}
        enableLike={config.enableLike}
        enableComment={config.enableComment}
        enableShare={config.enableShare}
        chapters={bookDetail?.chapters ?? []}
        collectionTitle={collectionTitle}
        collectionBooks={collectionBooks}
        isSeries={isSeries}
      />

      <Link
        href={`/book/${slug}`}
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-[var(--reader-muted)] hover:text-[var(--reader-terracotta)]"
      >
        <ArrowLeft className="h-4 w-4" />
        {chapter.book.judul}
      </Link>

      <h1
        className="mb-8 text-2xl font-semibold text-[var(--reader-foreground)] sm:text-3xl"
        style={{ fontFamily: 'var(--font-source-serif)' }}
      >
        {chapter.orderIndex}. {chapter.judul}
      </h1>

      {config.enableChapterStructure && sections.length >= 2 && (
        <details className="mb-8 rounded-xl border border-[var(--reader-border)] bg-[var(--reader-surface)] px-4 py-3 text-sm" open>
          <summary className="cursor-pointer font-medium text-[var(--reader-foreground)]">Daftar bagian ({sections.length})</summary>
          <ol className="mt-3 space-y-1.5 pl-1">
            {sections.map((section, index) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="text-[var(--reader-muted)] hover:text-[var(--reader-terracotta)]">
                  {index + 1}. {section.title}
                </a>
              </li>
            ))}
          </ol>
        </details>
      )}

      <HighlightableChapter
        key={chapter.id}
        chapterId={chapter.id}
        konten={chapter.konten}
        copySourceLabel={`${chapter.book.judul} — ${config.nama}`}
        copyProtection={{
          blockCopy: config.blockContentCopy,
          attributionEnabled: config.copyAttributionEnabled,
          attributionMaxChars: config.copyAttributionMaxChars,
        }}
        className="reading-text chapter-content text-[var(--reader-foreground)]"
        attachmentBasePath={`/public/platforms/${encodeURIComponent(platformSlug)}/books/${encodeURIComponent(slug)}/chapters/${chapter.orderIndex}/attachments`}
        blocks={chapter.blocks ?? []}
        blockContext={{ platformSlug, bookSlug: slug, orderIndex: chapter.orderIndex }}
        blocksEnabled={config.enableInteractiveBlock}
        videos={chapter.videos}
        loginHref={`/auth/login?next=${encodeURIComponent(chapterPath)}`}
      />

      {references.length > 0 && (
        <section aria-labelledby="chapter-references" className="mt-10 border-t border-[var(--reader-border)] pt-6">
          <h2 id="chapter-references" className="mb-3 text-base font-semibold text-[var(--reader-foreground)]">
            Referensi
          </h2>
          <ol className="space-y-2 text-sm text-[var(--reader-muted)]">
            {references.map((reference) => (
              <li key={reference.id} className="flex gap-2">
                <span className="shrink-0 font-medium">[{reference.orderIndex}]</span>
                <span className="min-w-0 break-words">
                  {[reference.author, reference.year !== null ? `(${reference.year})` : null].filter(Boolean).join(' ')}
                  {(reference.author || reference.year !== null) && '. '}
                  <em>{reference.title}</em>
                  {reference.publisher && `. ${reference.publisher}`}
                  {reference.pages && `, hlm. ${reference.pages}`}
                  {reference.doi && `. doi:${reference.doi}`}
                  {reference.url && (
                    <>
                      {'. '}
                      <a href={reference.url} target="_blank" rel="noopener nofollow ugc" className="underline underline-offset-2 hover:text-[var(--reader-terracotta)]">
                        Tautan
                      </a>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {config.enableRating && config.ratingMode === 'chapter' && (
        <div className="mt-10 flex flex-col items-start gap-2 border-t border-[var(--reader-border)] pt-6">
          <p className="text-sm font-medium text-[var(--reader-foreground)]">Rating Chapter ini</p>
          <StarRatingDisplay average={chapter.ratingAverage} count={chapter.ratingCount} size="md" />
          <ChapterRatingWidget chapterId={chapter.id} />
        </div>
      )}

      <AdSlot slot={config.adSlots.chapterReader} borderColor={config.adSlots.borderColor} className="mt-10" />

      {config.donation && <DonationCallout settings={config.donation} location="chapter_end" />}

      <nav className="mt-12 flex items-center justify-between gap-4 border-t border-[var(--reader-border)] pt-6">
        {chapter.prevOrderIndex !== null ? (
          <Link
            href={`/book/${slug}/chapter/${chapter.prevOrderIndex}`}
            className="flex items-center gap-1.5 rounded-full border border-[var(--reader-border)] bg-[var(--reader-surface)] px-4 py-2 text-sm text-[var(--reader-foreground)] transition-colors hover:border-[var(--reader-terracotta)] hover:text-[var(--reader-terracotta)]"
          >
            <ChevronLeft className="h-4 w-4" />
            Sebelumnya
          </Link>
        ) : (
          <span />
        )}

        {chapter.nextOrderIndex !== null && (
          <Link
            href={`/book/${slug}/chapter/${chapter.nextOrderIndex}`}
            className="flex items-center gap-1.5 rounded-full bg-[var(--reader-button-bg,var(--reader-terracotta))] px-4 py-2 text-sm font-medium text-[var(--reader-button-text,var(--reader-terracotta-foreground))] transition-opacity hover:opacity-90"
          >
            Berikutnya
            <ChevronRight className="h-4 w-4" />
          </Link>
        )}
      </nav>
    </div>
    </div>
  );
}
