'use client';

import { useEffect, useState } from 'react';
import { ShoppingBag } from 'lucide-react';

import { BookMasonryGrid } from '@/components/reader/book-masonry-grid';
import { useAuth } from '@/hooks/use-auth';
import { apiClient } from '@/lib/api-client';
import type { AccessibleBookDto, BookCatalogDto, MyAccessibleBooksDto } from '@/lib/public-types';

interface ScopeBookListProps {
  scope: { type: 'series' | 'library'; id: string };
  platformSlug: string;
  /** Book publik (SSR). */
  books: BookCatalogDto[];
  /** Book yang diturunkan karena monetisasi dimatikan (dari API publik). */
  unavailableBookCount: number;
  emptyText: string;
  unavailableText: string;
  showRating?: boolean;
  showLike?: boolean;
  showComment?: boolean;
}

/**
 * Daftar Book halaman Series/Library. Saat monetisasi Platform dimatikan,
 * Book berbayar diturunkan dari katalog (M-D5) tapi pembelinya tetap boleh
 * membaca (M-D6) — komponen ini menambahkan Book tersebut KHUSUS untuk
 * pembeli yang login. Pengunjung lain (dan SEO) tetap melihat daftar publik.
 */
export function ScopeBookList({
  scope,
  platformSlug,
  books,
  unavailableBookCount,
  emptyText,
  unavailableText,
  showRating,
  showLike,
  showComment,
}: ScopeBookListProps) {
  const { isLoggedIn, loading: authLoading } = useAuth();
  const [purchased, setPurchased] = useState<AccessibleBookDto[]>([]);

  useEffect(() => {
    // Hanya bila memang ada Book tersembunyi — tidak menambah request di halaman normal.
    if (authLoading || !isLoggedIn || unavailableBookCount <= 0) return;
    let cancelled = false;
    const segment = scope.type === 'series' ? 'series' : 'libraries';
    apiClient<MyAccessibleBooksDto>(
      `/public/platforms/${encodeURIComponent(platformSlug)}/me/${segment}/${encodeURIComponent(scope.id)}/books`,
    )
      .then((data) => {
        if (!cancelled) setPurchased(data.books.filter((book) => book.hiddenFromCatalog));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [authLoading, isLoggedIn, unavailableBookCount, platformSlug, scope.type, scope.id]);

  const gridProps = { platformSlug, showStatus: true, showRating, showLike, showComment };
  const emptyBox = 'rounded-lg border border-[var(--reader-border)] bg-[var(--reader-surface)] px-4 py-8 text-center text-sm text-[var(--reader-muted)]';

  return (
    <div className="space-y-8">
      {purchased.length > 0 && (
        <section>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--reader-foreground)]" style={{ fontFamily: 'var(--font-source-serif)' }}>
            <ShoppingBag className="h-4 w-4 text-[var(--reader-terracotta)]" />
            Dari pembelianmu
          </h2>
          <p className="mb-4 mt-1 text-sm text-[var(--reader-muted)]">
            Sedang tidak dijual dan tidak tampil untuk pembaca lain, tapi tetap bisa kamu baca karena sudah membelinya.
          </p>
          <BookMasonryGrid books={purchased} {...gridProps} />
        </section>
      )}

      {books.length > 0 ? (
        <BookMasonryGrid books={books} {...gridProps} />
      ) : purchased.length === 0 ? (
        <p className={emptyBox}>{unavailableBookCount > 0 ? unavailableText : emptyText}</p>
      ) : null}
    </div>
  );
}
