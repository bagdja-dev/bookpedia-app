'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, Check, ClipboardList, FileText, Link2 } from 'lucide-react';
import { toast } from 'sonner';

import { useAuth } from '@/hooks/use-auth';
import { apiClient, ApiError } from '@/lib/api-client';
import {
  BLOCK_TYPE_LABEL,
  formatFileSize,
  RESPONSE_STATUS_LABEL,
  type ChecklistConfig,
  type WorkbookItem,
  type WorksheetConfig,
} from '@/lib/interactive-blocks';

function WorkbookValue({ item, onOpenFile }: { item: WorkbookItem; onOpenFile: (fileId: string) => void }) {
  const value = item.value;
  const files = item.files;
  const links = value.links ?? [];
  const evidence = (files.length > 0 || links.length > 0) && (
    <ul className="space-y-1 text-sm">
      {files.map((file) => (
        <li key={file.id}>
          <button type="button" onClick={() => onOpenFile(file.id)} className="inline-flex items-center gap-1.5 hover:underline">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" /> {file.fileName}
            <span className="text-xs text-[var(--reader-muted)]">({formatFileSize(file.sizeBytes)})</span>
          </button>
        </li>
      ))}
      {links.map((link) => (
        <li key={link}>
          <a href={link} target="_blank" rel="noopener nofollow ugc" className="inline-flex items-center gap-1.5 break-all hover:underline">
            <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {link}
          </a>
        </li>
      ))}
    </ul>
  );

  switch (item.blockType) {
    case 'checklist': {
      const config = item.blockConfig as ChecklistConfig;
      const checked = new Set(value.checked ?? []);
      return (
        <ul className="space-y-1 text-sm">
          {config.items.map((label, index) => (
            <li key={index} className="flex items-start gap-2">
              <span
                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[var(--reader-border)] ${checked.has(index) ? 'bg-[var(--reader-terracotta)] text-white' : ''}`}
              >
                {checked.has(index) && <Check className="h-3 w-3" />}
              </span>
              {label}
            </li>
          ))}
        </ul>
      );
    }
    case 'text':
      return <p className="whitespace-pre-line text-sm">{value.text || <span className="text-[var(--reader-muted)]">Belum diisi.</span>}</p>;
    case 'worksheet': {
      const config = item.blockConfig as WorksheetConfig;
      const rows = (value.rows ?? []).filter((row) => Object.values(row).some((cell) => cell?.trim()));
      if (rows.length === 0) return <p className="text-sm text-[var(--reader-muted)]">Belum diisi.</p>;
      return (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[24rem] border-collapse text-sm">
            <thead>
              <tr>
                {config.columns.map((column) => (
                  <th key={column.key} className="border border-[var(--reader-border)] px-2 py-1.5 text-left font-semibold">
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {config.columns.map((column) => (
                    <td key={column.key} className="border border-[var(--reader-border)] px-2 py-1.5">
                      {row[column.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case 'evidence':
      return evidence || <p className="text-sm text-[var(--reader-muted)]">Belum ada bukti.</p>;
    case 'assignment':
      return (
        <div className="space-y-2">
          {value.text && <p className="whitespace-pre-line text-sm">{value.text}</p>}
          {evidence}
          {item.feedback && (
            <div className="rounded-lg border border-[var(--reader-border)] px-3 py-2 text-sm">
              <p className="text-xs font-semibold">Masukan penulis</p>
              <p className="whitespace-pre-line">{item.feedback}</p>
            </div>
          )}
        </div>
      );
  }
}

/** Workbook pembaca — semua isian blok interaktif di Platform ini (konten edukasi fase 3). */
export function MyWorkbook({ platformSlug }: { platformSlug: string }) {
  const { isLoggedIn, loading: authLoading } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<WorkbookItem[] | null>(null);
  const [bookFilter, setBookFilter] = useState('');

  useEffect(() => {
    if (authLoading) return;
    if (!isLoggedIn) {
      router.replace('/auth/login?next=/my/workbook');
      return;
    }
    let cancelled = false;
    void apiClient<{ items: WorkbookItem[] }>(`/public/platforms/${encodeURIComponent(platformSlug)}/me/workbook`)
      .then((data) => {
        if (!cancelled) setItems(data.items);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, isLoggedIn, platformSlug, router]);

  const books = useMemo(() => {
    const map = new Map<string, WorkbookItem['book']>();
    for (const item of items ?? []) map.set(item.book.id, item.book);
    return [...map.values()];
  }, [items]);

  const groups = useMemo(() => {
    const visible = (items ?? []).filter((item) => !bookFilter || item.book.id === bookFilter);
    const byBook = new Map<string, { book: WorkbookItem['book']; chapters: Map<string, { chapter: WorkbookItem['chapter']; items: WorkbookItem[] }> }>();
    for (const item of visible) {
      const bookGroup = byBook.get(item.book.id) ?? { book: item.book, chapters: new Map() };
      const chapterGroup = bookGroup.chapters.get(item.chapter.id) ?? { chapter: item.chapter, items: [] };
      chapterGroup.items.push(item);
      bookGroup.chapters.set(item.chapter.id, chapterGroup);
      byBook.set(item.book.id, bookGroup);
    }
    return [...byBook.values()];
  }, [items, bookFilter]);

  async function openFile(fileId: string) {
    try {
      const { url } = await apiClient<{ url: string }>(`/public/platforms/${encodeURIComponent(platformSlug)}/me/block-files/${fileId}/download-url`);
      window.open(url, '_blank', 'noopener');
    } catch (cause) {
      toast.error(cause instanceof ApiError ? cause.message : 'File belum bisa dibuka.');
    }
  }

  return (
    <div className="space-y-6 text-[var(--reader-foreground)]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold sm:text-3xl" style={{ fontFamily: 'var(--font-source-serif)' }}>
            Workbook Saya
          </h1>
          <p className="mt-1 text-sm text-[var(--reader-muted)]">Semua isian, worksheet, dan tugas Anda. Hanya Anda yang bisa melihatnya.</p>
        </div>
        {books.length > 1 && (
          <select
            aria-label="Filter Book"
            value={bookFilter}
            onChange={(event) => setBookFilter(event.target.value)}
            className="rounded-full border border-[var(--reader-border)] bg-[var(--reader-surface)] px-3 py-1.5 text-sm"
          >
            <option value="">Semua Book</option>
            {books.map((book) => (
              <option key={book.id} value={book.id}>
                {book.judul}
              </option>
            ))}
          </select>
        )}
      </div>

      {items === null ? (
        <p className="text-sm text-[var(--reader-muted)]">Memuat Workbook…</p>
      ) : groups.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[var(--reader-border)] px-6 py-12 text-center">
          <ClipboardList className="h-8 w-8 text-[var(--reader-muted)]" aria-hidden="true" />
          <p className="font-medium">Workbook masih kosong</p>
          <p className="text-sm text-[var(--reader-muted)]">Isi checklist, worksheet, atau tugas di Chapter — semuanya otomatis tersimpan di sini.</p>
        </div>
      ) : (
        groups.map(({ book, chapters }) => (
          <section key={book.id} className="space-y-4">
            <h2 className="text-lg font-semibold">{book.judul}</h2>
            {[...chapters.values()].map(({ chapter, items: chapterItems }) => (
              <div key={chapter.id} className="space-y-3 rounded-xl border border-[var(--reader-border)] bg-[var(--reader-surface)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    {chapter.orderIndex}. {chapter.judul}
                  </h3>
                  <Link
                    href={`/book/${encodeURIComponent(book.slug)}/chapter/${chapter.orderIndex}`}
                    className="inline-flex items-center gap-1 text-xs text-[var(--reader-muted)] hover:text-[var(--reader-terracotta)]"
                  >
                    Buka Chapter <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                {chapterItems.map((item) => (
                  <div key={item.blockId} className="space-y-2 border-t border-[var(--reader-border)] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium">
                        <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--reader-terracotta)]">
                          {BLOCK_TYPE_LABEL[item.blockType]}
                        </span>
                        {item.blockTitle}
                      </p>
                      {item.blockType === 'assignment' && (
                        <span className="rounded-full border border-[var(--reader-border)] px-2.5 py-0.5 text-xs">{RESPONSE_STATUS_LABEL[item.status]}</span>
                      )}
                    </div>
                    {item.isOrphaned && <p className="text-xs text-[var(--reader-muted)]">Blok ini sudah dihapus penulis dari Chapter; isian Anda tetap disimpan.</p>}
                    <WorkbookValue item={item} onOpenFile={(fileId) => void openFile(fileId)} />
                  </div>
                ))}
              </div>
            ))}
          </section>
        ))
      )}
    </div>
  );
}
