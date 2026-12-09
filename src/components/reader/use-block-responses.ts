'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { apiClient, ApiError } from '@/lib/api-client';
import type { BlockResponse, BlockValue, ChapterArtifact, ReaderBlockFile } from '@/lib/interactive-blocks';

const SAVE_DELAY_MS = 1000;

export type BlockSaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface ChapterBlockContext {
  platformSlug: string;
  bookSlug: string;
  orderIndex: number;
}

/**
 * Isian pembaca untuk semua blok interaktif di satu Chapter (konten edukasi
 * fase 3). Simpan otomatis (debounce) per blok; nilai lokal tidak ditimpa
 * respons server supaya ketikan tidak "melompat".
 */
export function useBlockResponses(context: ChapterBlockContext | null, enabled: boolean, hasArtifacts = false) {
  const [responses, setResponses] = useState<Record<string, BlockResponse>>({});
  const [values, setValues] = useState<Record<string, BlockValue>>({});
  const [saveState, setSaveState] = useState<Record<string, BlockSaveState>>({});
  const [loaded, setLoaded] = useState(false);
  const [artifacts, setArtifacts] = useState<Record<string, ChapterArtifact>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pending = useRef<Record<string, BlockValue>>({});

  const basePath = context
    ? `/public/platforms/${encodeURIComponent(context.platformSlug)}/books/${encodeURIComponent(context.bookSlug)}/chapters/${context.orderIndex}`
    : null;

  useEffect(() => {
    if (!enabled || !basePath) return;
    let cancelled = false;
    void apiClient<BlockResponse[]>(`${basePath}/block-responses`)
      .then((list) => {
        if (cancelled) return;
        setResponses(Object.fromEntries(list.map((response) => [response.blockId, response])));
        setValues(Object.fromEntries(list.map((response) => [response.blockId, response.value])));
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [basePath, enabled]);

  // Fase 4 — isian pembaca dari blok keluaran (buku sebelumnya) untuk blok artefak di Chapter ini.
  useEffect(() => {
    if (!enabled || !basePath || !hasArtifacts) return;
    let cancelled = false;
    void apiClient<ChapterArtifact[]>(`${basePath}/artifacts`)
      .then((list) => {
        if (!cancelled) setArtifacts(Object.fromEntries(list.map((artifact) => [artifact.blockId, artifact])));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [basePath, enabled, hasArtifacts]);

  useEffect(() => {
    const scheduled = timers.current;
    return () => {
      Object.values(scheduled).forEach(clearTimeout);
    };
  }, []);

  const persist = useCallback(
    async (blockId: string) => {
      if (!basePath) return;
      const value = pending.current[blockId];
      if (!value) return;
      delete pending.current[blockId];
      setSaveState((current) => ({ ...current, [blockId]: 'saving' }));
      try {
        const saved = await apiClient<BlockResponse>(`${basePath}/blocks/${blockId}/response`, {
          method: 'PUT',
          body: JSON.stringify({ value }),
        });
        setResponses((current) => ({ ...current, [blockId]: saved }));
        setSaveState((current) => ({ ...current, [blockId]: pending.current[blockId] ? 'saving' : 'saved' }));
      } catch (cause) {
        setSaveState((current) => ({ ...current, [blockId]: 'error' }));
        toast.error(cause instanceof ApiError ? cause.message : 'Isian gagal disimpan.');
      }
    },
    [basePath],
  );

  const setValue = useCallback(
    (blockId: string, value: BlockValue, immediate = false) => {
      setValues((current) => ({ ...current, [blockId]: value }));
      pending.current[blockId] = value;
      clearTimeout(timers.current[blockId]);
      if (immediate) {
        void persist(blockId);
      } else {
        timers.current[blockId] = setTimeout(() => void persist(blockId), SAVE_DELAY_MS);
      }
    },
    [persist],
  );

  const submit = useCallback(
    async (blockId: string) => {
      if (!basePath) return;
      clearTimeout(timers.current[blockId]);
      await persist(blockId);
      try {
        const submitted = await apiClient<BlockResponse>(`${basePath}/blocks/${blockId}/submit`, { method: 'POST' });
        setResponses((current) => ({ ...current, [blockId]: submitted }));
        toast.success('Tugas terkirim ke penulis.');
      } catch (cause) {
        toast.error(cause instanceof ApiError ? cause.message : 'Tugas gagal dikirim.');
      }
    },
    [basePath, persist],
  );

  const uploadFile = useCallback(
    async (blockId: string, file: File): Promise<ReaderBlockFile> => {
      if (!context) throw new Error('Chapter tidak dikenal.');
      if (file.size > 10 * 1024 * 1024) throw new Error('Ukuran file bukti maksimal 10MB.');
      const form = new FormData();
      form.append('platformSlug', context.platformSlug);
      form.append('bookSlug', context.bookSlug);
      form.append('orderIndex', String(context.orderIndex));
      form.append('blockId', blockId);
      form.append('file', file);
      const res = await fetch('/api/reader-block-files', { method: 'POST', body: form });
      const data = (await res.json().catch(() => null)) as (ReaderBlockFile & { error?: string }) | null;
      if (!res.ok || !data) throw new Error(data?.error ?? 'Gagal mengunggah file.');
      return data;
    },
    [context],
  );

  const fileUrl = useCallback(
    async (fileId: string) => {
      if (!context) return;
      try {
        const { url } = await apiClient<{ url: string }>(
          `/public/platforms/${encodeURIComponent(context.platformSlug)}/me/block-files/${fileId}/download-url`,
        );
        window.open(url, '_blank', 'noopener');
      } catch (cause) {
        toast.error(cause instanceof ApiError ? cause.message : 'File belum bisa dibuka.');
      }
    },
    [context],
  );

  return { responses, values, saveState, loaded, artifacts, setValue, submit, uploadFile, fileUrl };
}
