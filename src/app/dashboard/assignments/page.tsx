'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ClipboardCheck, ExternalLink, FileText, Link2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { LoadingSpinner } from '@/components/loading-spinner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { apiClient, ApiError } from '@/lib/api-client';
import {
  formatFileSize,
  RESPONSE_STATUS_LABEL,
  type AssignmentDetail,
  type AssignmentListItem,
  type BlockResponseStatus,
} from '@/lib/interactive-blocks';

const PAGE_SIZE = 20;
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

type StatusFilter = '' | Exclude<BlockResponseStatus, 'draft'>;
const FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'submitted', label: 'Perlu ditinjau' },
  { value: 'revision_requested', label: 'Perlu revisi' },
  { value: 'reviewed', label: 'Diterima' },
  { value: '', label: 'Semua' },
];

const STATUS_VARIANT: Record<BlockResponseStatus, 'default' | 'secondary' | 'outline'> = {
  draft: 'outline',
  submitted: 'default',
  revision_requested: 'outline',
  reviewed: 'secondary',
};

function AssignmentDetailDialog({ responseId, onClose, onReviewed }: { responseId: string | null; onClose: () => void; onReviewed: () => void }) {
  const [detail, setDetail] = useState<AssignmentDetail | null>(null);
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState<'reviewed' | 'revision_requested' | null>(null);

  useEffect(() => {
    if (!responseId) return;
    let cancelled = false;
    // Kosongkan dulu supaya tidak menampilkan detail tugas sebelumnya.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDetail(null);
    void apiClient<AssignmentDetail>(`/libraries/me/assignments/${responseId}`)
      .then((data) => {
        if (cancelled) return;
        setDetail(data);
        setFeedback(data.feedback ?? '');
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          toast.error(cause instanceof ApiError ? cause.message : 'Tugas gagal dimuat.');
          onClose();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [responseId, onClose]);

  async function review(status: 'reviewed' | 'revision_requested') {
    if (!detail) return;
    setSaving(status);
    try {
      const updated = await apiClient<AssignmentDetail>(`/libraries/me/assignments/${detail.responseId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, feedback: feedback.trim() || undefined }),
      });
      setDetail(updated);
      toast.success(status === 'reviewed' ? 'Tugas diterima. Pembaca mendapat notifikasi.' : 'Revisi diminta. Pembaca mendapat notifikasi.');
      onReviewed();
    } catch (cause) {
      toast.error(cause instanceof ApiError ? cause.message : 'Gagal menyimpan tinjauan.');
    } finally {
      setSaving(null);
    }
  }

  async function openFile(fileId: string) {
    if (!detail) return;
    try {
      const { url } = await apiClient<{ url: string }>(`/libraries/me/assignments/${detail.responseId}/files/${fileId}/download-url`);
      window.open(url, '_blank', 'noopener');
    } catch (cause) {
      toast.error(cause instanceof ApiError ? cause.message : 'File belum bisa dibuka.');
    }
  }

  return (
    <Dialog open={responseId !== null} onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {!detail ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-5">
            <DialogHeader>
              <DialogTitle>{detail.blockTitle}</DialogTitle>
              <DialogDescription>
                {detail.reader.displayName ?? 'Pembaca'} · {detail.book.judul}, Chapter {detail.chapter.orderIndex}
                {detail.submittedAt && ` · dikirim ${dateFormat.format(new Date(detail.submittedAt))}`}
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-lg bg-muted/50 p-3 text-sm">
              <p className="mb-1 text-xs font-semibold text-muted-foreground">Instruksi tugas</p>
              <p className="whitespace-pre-line">{detail.blockConfig.instruction}</p>
              {detail.blockConfig.target && <p className="mt-1 text-xs text-muted-foreground">Target: {detail.blockConfig.target}</p>}
            </div>

            <div className="space-y-2">
              <p className="text-sm font-semibold">Laporan pembaca</p>
              <p className="whitespace-pre-line text-sm">{detail.value.text || <span className="text-muted-foreground">Tanpa laporan tertulis.</span>}</p>
            </div>

            {(detail.files.length > 0 || (detail.value.links ?? []).length > 0) && (
              <div className="space-y-2">
                <p className="text-sm font-semibold">Bukti</p>
                <ul className="space-y-1.5 text-sm">
                  {detail.files.map((file) => (
                    <li key={file.id}>
                      <button type="button" className="inline-flex items-center gap-1.5 hover:underline" onClick={() => void openFile(file.id)}>
                        <FileText className="h-4 w-4" aria-hidden="true" /> {file.fileName}
                        <span className="text-xs text-muted-foreground">({formatFileSize(file.sizeBytes)})</span>
                      </button>
                    </li>
                  ))}
                  {(detail.value.links ?? []).map((link) => (
                    <li key={link}>
                      <a href={link} target="_blank" rel="noopener nofollow ugc" className="inline-flex items-center gap-1.5 break-all hover:underline">
                        <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" /> {link}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="assignment-feedback" className="text-sm font-semibold">
                Masukan untuk pembaca
              </label>
              <Textarea
                id="assignment-feedback"
                rows={4}
                maxLength={3000}
                placeholder="Apa yang sudah baik, apa yang perlu diperbaiki."
                value={feedback}
                onChange={(event) => setFeedback(event.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant={STATUS_VARIANT[detail.status]}>{RESPONSE_STATUS_LABEL[detail.status]}</Badge>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={saving !== null || detail.status === 'revision_requested'}
                  onClick={() => void review('revision_requested')}
                >
                  {saving === 'revision_requested' && <Loader2 className="h-4 w-4 animate-spin" />}
                  Minta revisi
                </Button>
                <Button disabled={saving !== null} onClick={() => void review('reviewed')}>
                  {saving === 'reviewed' && <Loader2 className="h-4 w-4 animate-spin" />}
                  {detail.status === 'reviewed' ? 'Perbarui masukan' : 'Terima tugas'}
                </Button>
              </div>
            </div>
            <a
              href={`/book/${encodeURIComponent(detail.book.slug)}/chapter/${detail.chapter.orderIndex}`}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              Lihat Chapter <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AssignmentsInbox() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const openedId = searchParams.get('response');
  const [status, setStatus] = useState<StatusFilter>('submitted');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: AssignmentListItem[]; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (status) query.set('status', status);
      setData(await apiClient<{ items: AssignmentListItem[]; total: number }>(`/libraries/me/assignments?${query.toString()}`));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Daftar tugas gagal dimuat.');
    }
  }, [page, status]);

  useEffect(() => {
    // Memulai request API; state diperbarui saat respons tiba.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const closeDetail = useCallback(() => router.replace('/dashboard/assignments'), [router]);
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <ClipboardCheck className="h-6 w-6" /> Tugas Pembaca
        </h1>
        <p className="text-sm text-muted-foreground">
          Tugas Lapangan yang dikirim pembaca. Isian lain (checklist, worksheet, catatan) tetap pribadi milik pembaca dan tidak tampil di sini.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter status">
        {FILTERS.map((filter) => (
          <Button
            key={filter.value || 'all'}
            role="tab"
            aria-selected={status === filter.value}
            size="sm"
            variant={status === filter.value ? 'default' : 'outline'}
            onClick={() => {
              setStatus(filter.value);
              setPage(1);
            }}
          >
            {filter.label}
          </Button>
        ))}
      </div>

      {error ? (
        <div className="space-y-3 rounded-xl border border-destructive/40 p-4">
          <p className="text-sm">{error}</p>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Coba lagi
          </Button>
        </div>
      ) : !data ? (
        <LoadingSpinner label="Memuat tugas…" />
      ) : data.items.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">Belum ada tugas di daftar ini.</div>
      ) : (
        <ul className="divide-y rounded-xl border">
          {data.items.map((item) => (
            <li key={item.responseId}>
              <button
                type="button"
                className="flex w-full flex-col gap-1 p-4 text-left transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between"
                onClick={() => router.replace(`/dashboard/assignments?response=${item.responseId}`)}
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.blockTitle}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {item.reader.displayName ?? 'Pembaca'} · {item.book.judul}, Chapter {item.chapter.orderIndex}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {item.submittedAt && <span className="text-xs text-muted-foreground">{dateFormat.format(new Date(item.submittedAt))}</span>}
                  <Badge variant={STATUS_VARIANT[item.status]}>{RESPONSE_STATUS_LABEL[item.status]}</Badge>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {data && totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
            Sebelumnya
          </Button>
          <span>
            {page} / {totalPages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>
            Berikutnya
          </Button>
        </div>
      )}

      <AssignmentDetailDialog responseId={openedId} onClose={closeDetail} onReviewed={() => void load()} />
    </div>
  );
}

/** Kotak masuk Tugas Pembaca (konten edukasi fase 3, plan §7.4). */
export default function AssignmentsPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Memuat…" />}>
      <AssignmentsInbox />
    </Suspense>
  );
}
