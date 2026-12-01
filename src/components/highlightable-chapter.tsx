'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type CSSProperties, type MouseEvent } from 'react';
import { toast } from 'sonner';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { apiClient, ApiError } from '@/lib/api-client';
import { withSectionAnchors } from '@/lib/chapter-sections';
import { useAuth } from '@/hooks/use-auth';
import { buildCopyAttribution } from '@/lib/copy-attribution';
import type { HighlightDto } from '@/lib/reader-types';

interface HighlightableChapterProps {
  chapterId: string;
  konten: string;
  /** Label sumber di atribusi saat menyalin, mis. "Judul Book — Nama Platform". */
  copySourceLabel: string;
  /** Pengaturan perlindungan konten Platform (Platform Settings). */
  copyProtection: {
    blockCopy: boolean;
    attributionEnabled: boolean;
    attributionMaxChars: number;
  };
  className?: string;
  style?: CSSProperties;
  /**
   * Path API lampiran Chapter ini (tanpa `/{id}/download-url`), mis.
   * `/public/platforms/{slug}/books/{bookSlug}/chapters/{n}/attachments`.
   */
  attachmentBasePath?: string;
}

interface PendingSelection {
  top: number;
  left: number;
  startOffset: number;
  endOffset: number;
}

/**
 * Membungkus render konten Chapter (HTML dari TipTap) dan menambahkan
 * highlight interaktif — lihat plan/bookpedia/execution-plan.md Fase 3 §3 untuk
 * algoritma lengkap yang diikuti di sini:
 *
 * - `startOffset`/`endOffset` = index karakter di PLAIN TEXT hasil
 *   `container.textContent` (bukan posisi di raw HTML), interval half-open.
 * - Selection -> offset pakai teknik `Range.toString().length` (bukan
 *   TreeWalker manual) karena otomatis flatten ke plain text.
 * - Overlay highlight tersimpan pakai `TreeWalker` + `Text.splitText()` +
 *   bungkus `<mark>`, RESET ke HTML original sebelum tiap re-apply supaya
 *   idempotent-safe (hindari `<mark>` menumpuk).
 *
 * Konten awal tetap dirender lewat `dangerouslySetInnerHTML` (bukan
 * dikosongkan lalu diisi via JS) supaya HTML hasil SSR dari page.tsx (server
 * component) utuh sampai ke client sebelum hydration — highlight overlay
 * baru menyusul lewat `useEffect` setelah mount.
 */
export function HighlightableChapter({
  chapterId,
  konten,
  copySourceLabel,
  copyProtection,
  className,
  style,
  attachmentBasePath,
}: HighlightableChapterProps) {
  const { isLoggedIn } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);
  const [highlights, setHighlights] = useState<HighlightDto[]>([]);
  const [pending, setPending] = useState<PendingSelection | null>(null);
  const [saving, setSaving] = useState(false);
  const [zoomedImage, setZoomedImage] = useState<{ src: string; alt: string } | null>(null);
  // Gambar Chapter (konten edukasi, plan §5.1) dimuat malas — atribut
  // `loading` tidak disimpan di DB (di luar whitelist sanitizer), jadi
  // ditambahkan saat render. Tidak mengubah textContent → offset highlight aman.
  const renderedKonten = useMemo(
    () => withSectionAnchors(konten.replace(/<img\b(?![^>]*\bloading=)/gi, '<img loading="lazy" decoding="async"')),
    [konten],
  );

  /** Lampiran privat: minta URL unduhan sementara (akses dicek API seperti baca Chapter). */
  async function downloadAttachment(element: HTMLElement) {
    const attachmentId = element.dataset.attachmentId;
    if (!attachmentId || !attachmentBasePath || element.dataset.loading === 'true') return;
    element.dataset.loading = 'true';
    try {
      const { url } = await apiClient<{ url: string }>(`${attachmentBasePath}/${attachmentId}/download-url`);
      window.open(url, '_blank', 'noopener');
    } catch (cause) {
      toast.error(cause instanceof ApiError ? cause.message : 'Lampiran belum bisa diunduh.');
    } finally {
      delete element.dataset.loading;
    }
  }
  const isTouchDevice = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

  const containerStyle = {
    ...style,
    userSelect: 'text' as const,
    WebkitUserSelect: 'text' as const,
    // Seleksi tetap aktif (highlight); callout tekan-lama iOS disembunyikan saat salin diblokir.
    WebkitTouchCallout: copyProtection.blockCopy ? 'none' as const : 'default' as const,
    touchAction: 'text' as const,
  } satisfies CSSProperties;

  const loadHighlights = useCallback(async () => {
    if (!isLoggedIn) return;
    try {
      const data = await apiClient<HighlightDto[]>(`/chapters/${chapterId}/highlights`);
      setHighlights(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('[HighlightableChapter] gagal memuat highlight:', err);
    }
  }, [chapterId, isLoggedIn]);

  useEffect(() => {
    loadHighlights();
  }, [loadHighlights]);

  // Render ulang overlay highlight setiap kali daftar highlight berubah.
  // Reset dulu ke `konten` original (prop, BUKAN baca ulang dari DOM yang
  // sudah termodifikasi) sebelum apply ulang semua highlight dari nol.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = renderedKonten;
    if (highlights.length === 0) return;

    const sorted = [...highlights].sort((a, b) => a.startOffset - b.startOffset);
    for (const hl of sorted) {
      applyHighlightMark(container, hl.startOffset, hl.endOffset);
    }
  }, [renderedKonten, highlights]);

  // Selection -> tampilkan popup mini "Highlight". Hanya untuk user login
  // (endpoint pembuatan highlight butuh auth).
  useEffect(() => {
    if (!isLoggedIn) return;
    const container = containerRef.current;
    if (!container) return;

    // Ambil ulang & narrow `container` di dalam handler itu sendiri (bukan
    // pakai `!` non-null assertion ke closure di atas) supaya TS bisa
    // menyempitkan tipenya di scope yang sama dengan pemakaiannya.
    function handleSelectionEnd() {
      const el = containerRef.current;
      if (!el) return;

      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0 || selection.isCollapsed || selection.toString().trim().length === 0) {
        setPending(null);
        return;
      }

      const selectionRange = selection.getRangeAt(0);
      if (!el.contains(selectionRange.commonAncestorContainer)) {
        setPending(null);
        return;
      }

      const preRangeStart = document.createRange();
      preRangeStart.selectNodeContents(el);
      preRangeStart.setEnd(selectionRange.startContainer, selectionRange.startOffset);
      const startOffset = preRangeStart.toString().length;

      const preRangeEnd = document.createRange();
      preRangeEnd.selectNodeContents(el);
      preRangeEnd.setEnd(selectionRange.endContainer, selectionRange.endOffset);
      const endOffset = preRangeEnd.toString().length;

      if (endOffset <= startOffset) {
        setPending(null);
        return;
      }

      const rect = selectionRange.getBoundingClientRect();
      setPending({
        top: rect.top,
        left: rect.left + rect.width / 2,
        startOffset,
        endOffset,
      });
    }

    const clearPopupOnStart = () => setPending(null);
    const events = ['mouseup', 'touchend', 'pointerup'] as const;
    for (const eventName of events) {
      container.addEventListener(eventName, handleSelectionEnd);
    }
    container.addEventListener('touchstart', clearPopupOnStart);
    container.addEventListener('mousedown', clearPopupOnStart);
    document.addEventListener('selectionchange', handleSelectionEnd);

    return () => {
      for (const eventName of events) {
        container.removeEventListener(eventName, handleSelectionEnd);
      }
      container.removeEventListener('touchstart', clearPopupOnStart);
      container.removeEventListener('mousedown', clearPopupOnStart);
      document.removeEventListener('selectionchange', handleSelectionEnd);
    };
  }, [isLoggedIn]);

  async function handleSaveHighlight() {
    if (!pending) return;
    setSaving(true);
    try {
      await apiClient(`/chapters/${chapterId}/highlights`, {
        method: 'POST',
        body: JSON.stringify({ startOffset: pending.startOffset, endOffset: pending.endOffset }),
      });
      window.getSelection()?.removeAllRanges();
      setPending(null);
      await loadHighlights();
    } catch (err) {
      console.error('[HighlightableChapter] gagal simpan highlight:', err);
    } finally {
      setSaving(false);
    }
  }

  function handleCancelHighlight() {
    window.getSelection()?.removeAllRanges();
    setPending(null);
  }

  /**
   * Copy/cut di isi Chapter: diblokir (blockCopy), atau clipboard diganti potongan +
   * tautan sumber (atribusi), atau dibiarkan normal bila keduanya nonaktif.
   */
  function handleCopy(event: ClipboardEvent<HTMLDivElement>) {
    if (copyProtection.blockCopy) {
      event.preventDefault();
      toast.info('Konten ini dilindungi dan tidak dapat disalin.');
      return;
    }
    if (!copyProtection.attributionEnabled) return;
    const selected = window.getSelection()?.toString() ?? '';
    if (!selected.trim()) return;
    const url = `${window.location.origin}${window.location.pathname}`;
    const attribution = buildCopyAttribution(selected, copySourceLabel, url, copyProtection.attributionMaxChars);
    event.clipboardData.setData('text/plain', attribution.text);
    event.clipboardData.setData('text/html', attribution.html);
    event.preventDefault();
  }

  return (
    <>
      <div
        ref={containerRef}
        className={className}
        style={containerStyle}
        onCopy={handleCopy}
        onCut={handleCopy}
        onClick={(event: MouseEvent<HTMLDivElement>) => {
          const attachment = event.target instanceof Element ? event.target.closest<HTMLElement>('div[data-attachment-id]') : null;
          if (attachment) {
            void downloadAttachment(attachment);
            return;
          }
          if (event.target instanceof HTMLImageElement) {
            setZoomedImage({ src: event.target.currentSrc || event.target.src, alt: event.target.alt });
          }
        }}
        onContextMenu={(event: MouseEvent<HTMLDivElement>) => {
          if (copyProtection.blockCopy) event.preventDefault();
        }}
        // Konten awal dari SSR — di-reset & di-overlay ulang lewat effect di
        // atas, string ini tidak berubah antar render (React tidak akan
        // menimpa manipulasi DOM manual kita selama nilainya sama).
        dangerouslySetInnerHTML={{ __html: renderedKonten }}
      />

      {pending && (
        <div
          className="pointer-events-none fixed z-20"
          style={
            isTouchDevice
              ? {
                  top: Math.max(20, pending.top - 56),
                  left: Math.min(window.innerWidth - 120, Math.max(30, pending.left - 10)),
                }
              : {
                  top: pending.top - 8,
                  left: pending.left,
                }
          }
        >
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-[var(--reader-border)] bg-[var(--reader-surface)] px-2 py-1.5 shadow-lg">
            {isTouchDevice && (
              <button
                type="button"
                onClick={handleCancelHighlight}
                className="rounded-full border border-[var(--reader-border)] px-3 py-1.5 text-[11px] font-medium text-[var(--reader-foreground)]"
              >
                Batal
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveHighlight}
              disabled={saving}
              className="rounded-full bg-[var(--reader-button-bg,var(--reader-terracotta))] px-3 py-1.5 text-[11px] font-medium text-[var(--reader-button-text,var(--reader-terracotta-foreground))] disabled:opacity-60"
            >
              {saving ? 'Menyimpan…' : 'Highlight'}
            </button>
          </div>
        </div>
      )}
      <Dialog open={zoomedImage !== null} onOpenChange={(open) => !open && setZoomedImage(null)}>
        <DialogContent className="max-w-[95vw] border-none bg-transparent p-0 shadow-none sm:max-w-[90vw]">
          <DialogTitle className="sr-only">{zoomedImage?.alt || 'Gambar'}</DialogTitle>
          {zoomedImage && (
            // eslint-disable-next-line @next/next/no-img-element -- gambar isi Chapter dari storage Bagdja
            <img src={zoomedImage.src} alt={zoomedImage.alt} className="max-h-[85vh] w-full rounded-lg object-contain" />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Bungkus rentang karakter `[start, end)` di plain-text `container` dengan
 * `<mark>`. Jalan ulang TreeWalker per pemanggilan (bukan sekali di luar)
 * supaya offset tetap benar setelah DOM berubah akibat highlight
 * sebelumnya — `splitText`/wrap tidak mengubah total `textContent`, jadi
 * running offset tetap konsisten antar pemanggilan.
 */
function applyHighlightMark(container: HTMLElement, start: number, end: number) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) {
    textNodes.push(node as Text);
  }

  let runningOffset = 0;
  for (const textNode of textNodes) {
    const length = textNode.textContent?.length ?? 0;
    const nodeStart = runningOffset;
    const nodeEnd = runningOffset + length;
    runningOffset = nodeEnd;

    if (nodeStart < end && nodeEnd > start) {
      const localStart = Math.max(0, start - nodeStart);
      const localEnd = Math.min(length, end - nodeStart);
      if (localStart >= localEnd) continue;

      let target = textNode;
      if (localEnd < length) {
        target.splitText(localEnd);
      }
      if (localStart > 0) {
        target = target.splitText(localStart);
      }

      const mark = document.createElement('mark');
      // Styling inline (bukan class Tailwind) — mark dibuat lewat DOM API
      // langsung, class Tailwind yang belum pernah dipakai di markup lain
      // bisa tidak ter-generate saat build.
      mark.style.background = '#f6d383';
      mark.style.color = 'inherit';
      mark.style.borderRadius = '2px';
      mark.style.padding = '0 1px';
      target.parentNode?.insertBefore(mark, target);
      mark.appendChild(target);
    }
  }
}
