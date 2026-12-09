'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type CSSProperties, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { apiClient, ApiError } from '@/lib/api-client';
import { withSectionAnchors } from '@/lib/chapter-sections';
import { withChapterMedia, type ChapterVideoPlayback } from '@/lib/chapter-media';
import { highlightCodeBlocks } from '@/lib/code-highlight';
import { useAuth } from '@/hooks/use-auth';
import { buildCopyAttribution } from '@/lib/copy-attribution';
import type { HighlightDto } from '@/lib/reader-types';
import type { PublicInteractiveBlock } from '@/lib/interactive-blocks';
import { InteractiveBlockView } from '@/components/reader/interactive-block-view';
import { useBlockResponses, type ChapterBlockContext } from '@/components/reader/use-block-responses';

/** Isi blok interaktif (React) BUKAN bagian teks Chapter — dikecualikan dari offset highlight. */
const BLOCK_SELECTOR = 'div[data-block-id]';
/** Referensi stabil — default `[]` baru tiap render akan memicu pasang-ulang isi Chapter terus-menerus. */
const NO_BLOCKS: PublicInteractiveBlock[] = [];

function isInsideBlock(node: Node, container: HTMLElement): boolean {
  const element = node instanceof Element ? node : node.parentElement;
  const block = element?.closest(BLOCK_SELECTOR);
  return Boolean(block && container.contains(block));
}

/** Text node isi Chapter (tanpa isi blok interaktif), urut dokumen. */
function chapterTextNodes(container: HTMLElement): Text[] {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (isInsideBlock(node, container) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes: Text[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) nodes.push(node as Text);
  return nodes;
}

/**
 * Offset karakter titik (node, offset) di plain text isi Chapter — setara
 * `Range.toString().length` dari awal container, tetapi melewati isi blok
 * interaktif supaya offset sama dengan `textContent` HTML tersimpan.
 */
function plainTextOffset(container: HTMLElement, boundaryNode: Node, boundaryOffset: number): number {
  const range = document.createRange();
  range.selectNodeContents(container);
  range.setEnd(boundaryNode, boundaryOffset);
  let total = 0;
  for (const text of chapterTextNodes(container)) {
    if (text === boundaryNode) {
      total += boundaryOffset;
      break;
    }
    if (range.intersectsNode(text)) total += text.length;
  }
  return total;
}

function removeHighlightMarks(container: HTMLElement) {
  container.querySelectorAll('mark[data-hl]').forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    mark.replaceWith(...Array.from(mark.childNodes));
    parent.normalize();
  });
}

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
  /** Konten edukasi fase 3 — blok interaktif Chapter ini + konteks untuk menyimpan isian. */
  blocks?: PublicInteractiveBlock[];
  blockContext?: ChapterBlockContext;
  /** false = fitur blok interaktif dimatikan admin (blok tampil, tidak bisa diisi). */
  blocksEnabled?: boolean;
  /** URL login dengan `next` kembali ke Chapter ini. */
  loginHref?: string;
  /** Konten edukasi fase 4 — URL putar sementara video unggahan, per id. */
  videos?: ChapterVideoPlayback;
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
  blocks = NO_BLOCKS,
  blockContext,
  blocksEnabled = false,
  loginHref = '/auth/login',
  videos,
}: HighlightableChapterProps) {
  const { isLoggedIn } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);
  const [highlights, setHighlights] = useState<HighlightDto[]>([]);
  const [pending, setPending] = useState<PendingSelection | null>(null);
  const [saving, setSaving] = useState(false);
  const [zoomedImage, setZoomedImage] = useState<{ src: string; alt: string } | null>(null);
  const [blockTargets, setBlockTargets] = useState<HTMLElement[]>([]);
  const [domVersion, setDomVersion] = useState(0);
  const blocksById = useMemo(() => new Map(blocks.map((block) => [block.id, block])), [blocks]);
  const hasArtifactBlocks = useMemo(() => blocks.some((block) => block.type === 'artifact'), [blocks]);
  const blockResponses = useBlockResponses(
    blocks.length > 0 ? (blockContext ?? null) : null,
    isLoggedIn && blocks.length > 0,
    hasArtifactBlocks,
  );
  // Gambar Chapter (konten edukasi, plan §5.1) dimuat malas — atribut
  // `loading` tidak disimpan di DB (di luar whitelist sanitizer), jadi
  // ditambahkan saat render. Tidak mengubah textContent → offset highlight aman.
  // Code block diwarnai di sini (span hljs-*), juga tanpa mengubah textContent.
  const renderedKonten = useMemo(
    () =>
      withChapterMedia(
        withSectionAnchors(highlightCodeBlocks(konten).replace(/<img\b(?![^>]*\bloading=)/gi, '<img loading="lazy" decoding="async"')),
        videos,
      ),
    [konten, videos],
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

  // Pasang isi Chapter SEKALI per konten. Highlight dipasang/dilepas tanpa
  // menimpa innerHTML lagi, supaya blok interaktif (React via portal) dan
  // isian pembaca di dalamnya tidak ikut ter-reset.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.innerHTML = renderedKonten;
    // Target portal blok interaktif = penanda di DOM yang baru dipasang.
    setBlockTargets(Array.from(container.querySelectorAll<HTMLElement>(BLOCK_SELECTOR)).filter((el) => blocksById.has(el.dataset.blockId ?? '')));
    setDomVersion((version) => version + 1);
  }, [renderedKonten, blocksById]);

  // Render ulang overlay highlight setiap kali daftar highlight berubah:
  // lepas semua <mark> lama lalu pasang ulang dari nol (idempotent).
  useEffect(() => {
    const container = containerRef.current;
    if (!container || domVersion === 0) return;
    removeHighlightMarks(container);
    if (highlights.length === 0) return;

    const sorted = [...highlights].sort((a, b) => a.startOffset - b.startOffset);
    for (const hl of sorted) {
      applyHighlightMark(container, hl.startOffset, hl.endOffset);
    }
  }, [highlights, domVersion]);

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
      if (
        !el.contains(selectionRange.commonAncestorContainer) ||
        isInsideBlock(selectionRange.startContainer, el) ||
        isInsideBlock(selectionRange.endContainer, el)
      ) {
        setPending(null);
        return;
      }

      const startOffset = plainTextOffset(el, selectionRange.startContainer, selectionRange.startOffset);
      const endOffset = plainTextOffset(el, selectionRange.endContainer, selectionRange.endOffset);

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
          if (event.target instanceof Node && containerRef.current && isInsideBlock(event.target, containerRef.current)) return;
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
      {blockTargets.map((target) => {
        const block = blocksById.get(target.dataset.blockId ?? '');
        if (!block) return null;
        return createPortal(
          <InteractiveBlockView
            block={block}
            response={blockResponses.responses[block.id]}
            value={blockResponses.values[block.id]}
            saveState={blockResponses.saveState[block.id]}
            artifact={blockResponses.artifacts[block.id]}
            isLoggedIn={isLoggedIn}
            featureEnabled={blocksEnabled}
            loginHref={loginHref}
            onChange={(value, immediate) => blockResponses.setValue(block.id, value, immediate)}
            onSubmit={() => blockResponses.submit(block.id)}
            onUpload={(file) => blockResponses.uploadFile(block.id, file)}
            onOpenFile={(fileId) => void blockResponses.fileUrl(fileId)}
          />,
          target,
          block.id,
        );
      })}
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
  const textNodes = chapterTextNodes(container);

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
      mark.dataset.hl = 'true';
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
