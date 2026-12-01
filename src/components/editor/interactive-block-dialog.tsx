'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  BLOCK_TYPE_LABEL,
  type AssignmentConfig,
  type BlockConfig,
  type ChecklistConfig,
  type EvidenceAccept,
  type EvidenceConfig,
  type InteractiveBlockType,
  type TextConfig,
  type WorksheetConfig,
} from '@/lib/interactive-blocks';

const TYPE_HELP: Record<InteractiveBlockType, string> = {
  checklist: 'Pembaca mencentang langkah atau kriteria.',
  text: 'Pembaca menulis jawaban, mis. problem statement atau refleksi.',
  worksheet: 'Tabel yang kolomnya Anda tentukan dan barisnya diisi pembaca, mis. matriks kompetitor.',
  evidence: 'Pembaca mengunggah file/foto atau menempel tautan sebagai bukti.',
  assignment: 'Tugas lapangan dengan laporan dan bukti, dikirim ke Anda untuk ditinjau.',
};

const ACCEPT_LABEL: Record<EvidenceAccept, string> = { both: 'File & tautan', file: 'File saja', link: 'Tautan saja' };

function defaultConfig(type: InteractiveBlockType): BlockConfig {
  switch (type) {
    case 'checklist':
      return { items: ['', ''] };
    case 'text':
      return { hint: '', multiline: true, maxLength: 2000 };
    case 'worksheet':
      return { columns: [{ key: 'c1', label: '', type: 'text' }, { key: 'c2', label: '', type: 'text' }], minRows: 3, maxRows: 20 };
    case 'evidence':
      return { accept: 'both', maxFiles: 3 };
    case 'assignment':
      return { instruction: '', target: '', dueDays: 7, requireEvidence: true, accept: 'both', maxFiles: 3 };
  }
}

export interface BlockDraft {
  type: InteractiveBlockType;
  title: string;
  config: BlockConfig;
}

interface Props {
  /** null = tertutup. `id` ada = mengubah blok yang sudah ada. */
  draft: (BlockDraft & { id?: string }) | null;
  onClose: () => void;
  onSave: (draft: BlockDraft & { id?: string }) => Promise<void>;
}

/** Dialog membuat/mengubah blok interaktif (konten edukasi fase 3). */
export function InteractiveBlockDialog({ draft, onClose, onSave }: Props) {
  const [title, setTitle] = useState('');
  const [config, setConfig] = useState<BlockConfig | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!draft) return;
    // Isi ulang form setiap kali dialog dibuka untuk blok lain.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTitle(draft.title);
    setConfig(draft.id ? draft.config : { ...defaultConfig(draft.type), ...(draft.config as object) });
  }, [draft]);

  if (!draft || !config) return null;
  const type = draft.type;

  function patch(next: Partial<BlockConfig>) {
    setConfig((current) => (current ? ({ ...current, ...next } as BlockConfig) : current));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!draft || !config) return;
    setSaving(true);
    try {
      await onSave({ id: draft.id, type, title: title.trim(), config });
      onClose();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Blok gagal disimpan.');
    } finally {
      setSaving(false);
    }
  }

  const checklist = config as ChecklistConfig;
  const text = config as TextConfig;
  const sheet = config as WorksheetConfig;
  const evidence = config as EvidenceConfig;
  const assignment = config as AssignmentConfig;

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {draft.id ? 'Atur' : 'Tambah'} {BLOCK_TYPE_LABEL[type]}
            </DialogTitle>
            <DialogDescription>{TYPE_HELP[type]}</DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="block-title">{type === 'text' ? 'Pertanyaan' : 'Judul'}</Label>
            <Input id="block-title" value={title} maxLength={200} required autoFocus onChange={(event) => setTitle(event.target.value)} />
          </div>

          {type === 'checklist' && (
            <div className="space-y-2">
              <Label>Item</Label>
              {checklist.items.map((item, index) => (
                <div key={index} className="flex gap-2">
                  <Input
                    aria-label={`Item ${index + 1}`}
                    value={item}
                    maxLength={300}
                    required
                    onChange={(event) => patch({ items: checklist.items.map((value, i) => (i === index ? event.target.value : value)) })}
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Hapus item"
                    disabled={checklist.items.length <= 1}
                    onClick={() => patch({ items: checklist.items.filter((_, i) => i !== index) })}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" disabled={checklist.items.length >= 50} onClick={() => patch({ items: [...checklist.items, ''] })}>
                <Plus className="h-4 w-4" /> Tambah item
              </Button>
            </div>
          )}

          {type === 'text' && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="block-hint">Petunjuk (opsional)</Label>
                <Input id="block-hint" value={text.hint} maxLength={500} onChange={(event) => patch({ hint: event.target.value })} />
              </div>
              <div className="flex flex-wrap items-end gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={text.multiline} onChange={(event) => patch({ multiline: event.target.checked })} />
                  Jawaban panjang (beberapa baris)
                </label>
                <div className="w-36 space-y-1.5">
                  <Label htmlFor="block-max">Maks karakter</Label>
                  <Input id="block-max" type="number" min={1} max={5000} value={text.maxLength} onChange={(event) => patch({ maxLength: Number(event.target.value) })} />
                </div>
              </div>
            </>
          )}

          {type === 'worksheet' && (
            <div className="space-y-2">
              <Label>Kolom</Label>
              {sheet.columns.map((column, index) => (
                <div key={index} className="flex gap-2">
                  <Input
                    aria-label={`Nama kolom ${index + 1}`}
                    placeholder={`Kolom ${index + 1}`}
                    value={column.label}
                    maxLength={80}
                    required
                    onChange={(event) =>
                      patch({ columns: sheet.columns.map((value, i) => (i === index ? { ...value, label: event.target.value } : value)) })
                    }
                  />
                  <select
                    aria-label={`Jenis kolom ${index + 1}`}
                    value={column.type}
                    onChange={(event) =>
                      patch({
                        columns: sheet.columns.map((value, i) => (i === index ? { ...value, type: event.target.value as 'text' | 'number' } : value)),
                      })
                    }
                    className="h-9 rounded-md border bg-background px-2 text-sm"
                  >
                    <option value="text">Teks</option>
                    <option value="number">Angka</option>
                  </select>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Hapus kolom"
                    disabled={sheet.columns.length <= 1}
                    onClick={() => patch({ columns: sheet.columns.filter((_, i) => i !== index) })}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={sheet.columns.length >= 8}
                onClick={() => patch({ columns: [...sheet.columns, { key: `c${sheet.columns.length + 1}`, label: '', type: 'text' }] })}
              >
                <Plus className="h-4 w-4" /> Tambah kolom
              </Button>
              <div className="flex gap-3 pt-2">
                <div className="w-32 space-y-1.5">
                  <Label htmlFor="block-min-rows">Baris awal</Label>
                  <Input id="block-min-rows" type="number" min={1} max={50} value={sheet.minRows} onChange={(event) => patch({ minRows: Number(event.target.value) })} />
                </div>
                <div className="w-32 space-y-1.5">
                  <Label htmlFor="block-max-rows">Baris maks</Label>
                  <Input id="block-max-rows" type="number" min={1} max={50} value={sheet.maxRows} onChange={(event) => patch({ maxRows: Number(event.target.value) })} />
                </div>
              </div>
            </div>
          )}

          {type === 'assignment' && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="block-instruction">Instruksi</Label>
                <Textarea
                  id="block-instruction"
                  rows={4}
                  maxLength={3000}
                  required
                  value={assignment.instruction}
                  onChange={(event) => patch({ instruction: event.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="block-target">Target (opsional)</Label>
                <Input id="block-target" maxLength={500} placeholder="mis. 5–10 wawancara" value={assignment.target} onChange={(event) => patch({ target: event.target.value })} />
              </div>
              <div className="flex flex-wrap items-end gap-4">
                <div className="w-36 space-y-1.5">
                  <Label htmlFor="block-due">Tenggat (hari)</Label>
                  <Input
                    id="block-due"
                    type="number"
                    min={1}
                    max={365}
                    placeholder="Tanpa tenggat"
                    value={assignment.dueDays ?? ''}
                    onChange={(event) => patch({ dueDays: event.target.value ? Number(event.target.value) : null })}
                  />
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={assignment.requireEvidence} onChange={(event) => patch({ requireEvidence: event.target.checked })} />
                  Wajib lampirkan bukti
                </label>
              </div>
              <p className="text-xs text-muted-foreground">Tenggat dihitung sejak pembaca pertama kali mengisi tugas.</p>
            </>
          )}

          {(type === 'evidence' || type === 'assignment') && (
            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="block-accept">Bukti yang diterima</Label>
                <select
                  id="block-accept"
                  value={evidence.accept}
                  onChange={(event) => patch({ accept: event.target.value as EvidenceAccept })}
                  className="h-9 rounded-md border bg-background px-2 text-sm"
                >
                  {(Object.keys(ACCEPT_LABEL) as EvidenceAccept[]).map((value) => (
                    <option key={value} value={value}>
                      {ACCEPT_LABEL[value]}
                    </option>
                  ))}
                </select>
              </div>
              {evidence.accept !== 'link' && (
                <div className="w-32 space-y-1.5">
                  <Label htmlFor="block-max-files">Maks file</Label>
                  <Input id="block-max-files" type="number" min={1} max={10} value={evidence.maxFiles} onChange={(event) => patch({ maxFiles: Number(event.target.value) })} />
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={saving || !title.trim()}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {draft.id ? 'Simpan' : 'Sisipkan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
