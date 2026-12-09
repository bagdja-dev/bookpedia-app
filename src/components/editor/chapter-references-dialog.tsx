'use client';

import { useEffect, useState } from 'react';
import { BookMarked, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { apiClient, ApiError } from '@/lib/api-client';
import type { ChapterReference } from '@/lib/public-types';

interface DraftReference {
  key: string;
  title: string;
  author: string;
  publisher: string;
  year: string;
  url: string;
  doi: string;
  pages: string;
}

function toDraft(reference: ChapterReference): DraftReference {
  return {
    key: reference.id,
    title: reference.title,
    author: reference.author ?? '',
    publisher: reference.publisher ?? '',
    year: reference.year !== null ? String(reference.year) : '',
    url: reference.url ?? '',
    doi: reference.doi ?? '',
    pages: reference.pages ?? '',
  };
}

function emptyDraft(): DraftReference {
  return { key: crypto.randomUUID(), title: '', author: '', publisher: '', year: '', url: '', doi: '', pages: '' };
}

interface Props {
  bookId: string;
  chapterId: string;
  /** false = fitur struktur dimatikan admin: referensi lama hanya bisa dihapus (E-D3). */
  editable: boolean;
}

/**
 * Tombol + dialog daftar referensi Chapter (konten edukasi fase 2,
 * plan/bookpedia/educational-content-plan.md §6.4). Nomor urut = nomor yang
 * penulis tulis di teks, mis. [1].
 */
export function ChapterReferencesButton({ bookId, chapterId, editable }: Props) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<DraftReference[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void apiClient<ChapterReference[]>(`/books/${bookId}/chapters/${chapterId}/references`)
      .then((references) => {
        if (cancelled) return;
        setItems(references.map(toDraft));
        setCount(references.length);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [bookId, chapterId]);

  // Fitur mati dan tidak ada referensi lama: tidak ada yang bisa dilakukan.
  if (!editable && !count) return null;

  function update(key: string, patch: Partial<DraftReference>) {
    setItems((current) => current?.map((item) => (item.key === key ? { ...item, ...patch } : item)) ?? current);
  }

  async function save() {
    if (!items) return;
    const filled = items.filter((item) => item.title.trim());
    setSaving(true);
    try {
      const saved = await apiClient<ChapterReference[]>(`/books/${bookId}/chapters/${chapterId}/references`, {
        method: 'PUT',
        body: JSON.stringify({
          items: filled.map((item) => ({
            title: item.title.trim(),
            author: item.author.trim() || null,
            publisher: item.publisher.trim() || null,
            year: item.year.trim() ? Number(item.year) : null,
            url: item.url.trim() || null,
            doi: item.doi.trim() || null,
            pages: item.pages.trim() || null,
          })),
        }),
      });
      setItems(saved.map(toDraft));
      setCount(saved.length);
      toast.success('Referensi disimpan.');
      setOpen(false);
    } catch (cause) {
      toast.error(cause instanceof ApiError ? cause.message : 'Gagal menyimpan referensi.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <BookMarked className="h-4 w-4" />
        Referensi{count ? ` (${count})` : ''}
      </Button>
      <Dialog open={open} onOpenChange={(next) => !saving && setOpen(next)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Referensi Chapter</DialogTitle>
            <DialogDescription>
              {editable
                ? 'Sumber yang dirujuk Chapter ini, tampil di akhir Chapter. Tandai di teks dengan nomornya, mis. [1].'
                : 'Fitur referensi dinonaktifkan admin Platform. Referensi lama tetap tampil untuk pembaca dan hanya bisa dihapus.'}
            </DialogDescription>
          </DialogHeader>

          {!items ? (
            <p className="text-sm text-muted-foreground">Memuat…</p>
          ) : (
            <ol className="space-y-3">
              {items.map((item, index) => (
                <li key={item.key} className="space-y-2 rounded-lg border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">[{index + 1}]</span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive"
                      aria-label={`Hapus referensi ${index + 1}`}
                      onClick={() => setItems((current) => current?.filter((entry) => entry.key !== item.key) ?? current)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <Input placeholder="Judul sumber *" value={item.title} maxLength={500} disabled={!editable} onChange={(e) => update(item.key, { title: e.target.value })} />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input placeholder="Penulis" value={item.author} maxLength={300} disabled={!editable} onChange={(e) => update(item.key, { author: e.target.value })} />
                    <Input placeholder="Penerbit / organisasi" value={item.publisher} maxLength={300} disabled={!editable} onChange={(e) => update(item.key, { publisher: e.target.value })} />
                    <Input placeholder="Tahun" inputMode="numeric" value={item.year} maxLength={4} disabled={!editable} onChange={(e) => update(item.key, { year: e.target.value.replace(/\D/g, '') })} />
                    <Input placeholder="Halaman" value={item.pages} maxLength={100} disabled={!editable} onChange={(e) => update(item.key, { pages: e.target.value })} />
                    <Input placeholder="Tautan https://" value={item.url} maxLength={1000} disabled={!editable} onChange={(e) => update(item.key, { url: e.target.value })} />
                    <Input placeholder="DOI" value={item.doi} maxLength={255} disabled={!editable} onChange={(e) => update(item.key, { doi: e.target.value })} />
                  </div>
                </li>
              ))}
              {items.length === 0 && <p className="text-sm text-muted-foreground">Belum ada referensi.</p>}
            </ol>
          )}

          <DialogFooter className="gap-2 sm:justify-between">
            {editable ? (
              <Button type="button" variant="outline" disabled={!items || items.length >= 100} onClick={() => setItems((current) => [...(current ?? []), emptyDraft()])}>
                <Plus className="h-4 w-4" /> Tambah referensi
              </Button>
            ) : (
              <span />
            )}
            <Button type="button" disabled={saving || !items} onClick={() => void save()}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
