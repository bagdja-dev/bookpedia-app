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
  ARTIFACT_SOURCE_TYPES,
  BLOCK_TYPE_LABEL,
  evaluateCalculator,
  formatCalculatorResult,
  type ArtifactConfig,
  type AssignmentConfig,
  type BlockConfig,
  type CalculatorConfig,
  type ChecklistConfig,
  type LibraryArtifactKey,
  type QuizConfig,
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
  calculator: 'Pembaca mengisi angka, hasil dihitung dari rumus Anda, mis. CLV atau margin.',
  quiz: 'Pilihan ganda untuk cek pemahaman. Kunci jawaban baru tampil setelah pembaca memeriksa.',
  artifact: 'Menampilkan isian pembaca dari blok keluaran di buku/chapter sebelumnya (estafet artefak).',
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
    case 'calculator':
      return {
        variables: [
          { name: 'harga', label: 'Harga', unit: 'Rp' },
          { name: 'jumlah', label: 'Jumlah', unit: '' },
        ],
        formula: 'harga * jumlah',
        resultLabel: 'Total',
        resultUnit: 'Rp',
        decimals: 0,
      };
    case 'quiz':
      return { questions: [{ prompt: '', options: ['', ''], correctIndex: 0, explanation: '' }] };
    case 'artifact':
      return { artifactKey: '' };
  }
}

export interface BlockDraft {
  type: InteractiveBlockType;
  title: string;
  config: BlockConfig;
  /** Kunci artefak keluaran (opsional, hanya jenis tertentu). */
  artifactKey?: string | null;
}

interface Props {
  /** null = tertutup. `id` ada = mengubah blok yang sudah ada. */
  draft: (BlockDraft & { id?: string }) | null;
  onClose: () => void;
  onSave: (draft: BlockDraft & { id?: string }) => Promise<void>;
  /** Daftar artefak keluaran di Studio (untuk blok artefak masukan). */
  loadArtifactKeys?: () => Promise<LibraryArtifactKey[]>;
}

/** Dialog membuat/mengubah blok interaktif (konten edukasi fase 3). */
export function InteractiveBlockDialog({ draft, onClose, onSave, loadArtifactKeys }: Props) {
  const [title, setTitle] = useState('');
  const [config, setConfig] = useState<BlockConfig | null>(null);
  /** Draft pemilik `config` — cegah render pertama memakai config jenis blok sebelumnya. */
  const [configDraft, setConfigDraft] = useState<Props['draft']>(null);
  const [artifactKey, setArtifactKey] = useState('');
  const [artifactKeys, setArtifactKeys] = useState<LibraryArtifactKey[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!draft) return;
    // Isi ulang form setiap kali dialog dibuka untuk blok lain.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTitle(draft.title);
    // Selalu gabung dengan default agar field yang hilang (mis. `questions`) tidak bikin crash.
    setConfig({ ...defaultConfig(draft.type), ...(draft.config as object) } as BlockConfig);
    setConfigDraft(draft);
    setArtifactKey(draft.artifactKey ?? '');
    setPreview({});
    if (draft.type === 'artifact' && loadArtifactKeys) {
      setArtifactKeys(null);
      void loadArtifactKeys()
        .then(setArtifactKeys)
        .catch(() => setArtifactKeys([]));
    }
  }, [draft, loadArtifactKeys]);

  if (!draft || !config || configDraft !== draft) return null;
  const type = draft.type;

  function patch(next: Partial<BlockConfig>) {
    setConfig((current) => (current ? ({ ...current, ...next } as BlockConfig) : current));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!draft || !config) return;
    setSaving(true);
    try {
      await onSave({
        id: draft.id,
        type,
        title: title.trim(),
        config,
        artifactKey: ARTIFACT_SOURCE_TYPES.includes(type) ? artifactKey.trim() || null : undefined,
      });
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
  const calculator = config as CalculatorConfig;
  const quiz = config as QuizConfig;
  const artifact = config as ArtifactConfig;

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

          {type === 'calculator' && (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label>Variabel (diisi pembaca)</Label>
                {calculator.variables.map((variable, index) => (
                  <div key={index} className="grid grid-cols-[1fr_1fr_5rem_auto] gap-2">
                    <Input
                      aria-label={`Nama variabel ${index + 1}`}
                      placeholder="nama_rumus"
                      value={variable.name}
                      maxLength={40}
                      required
                      onChange={(event) =>
                        patch({ variables: calculator.variables.map((value, i) => (i === index ? { ...value, name: event.target.value.replace(/\s/g, '_') } : value)) })
                      }
                    />
                    <Input
                      aria-label={`Label variabel ${index + 1}`}
                      placeholder="Label"
                      value={variable.label}
                      maxLength={80}
                      required
                      onChange={(event) => patch({ variables: calculator.variables.map((value, i) => (i === index ? { ...value, label: event.target.value } : value)) })}
                    />
                    <Input
                      aria-label={`Satuan variabel ${index + 1}`}
                      placeholder="Satuan"
                      value={variable.unit}
                      maxLength={20}
                      onChange={(event) => patch({ variables: calculator.variables.map((value, i) => (i === index ? { ...value, unit: event.target.value } : value)) })}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Hapus variabel"
                      disabled={calculator.variables.length <= 1}
                      onClick={() => patch({ variables: calculator.variables.filter((_, i) => i !== index) })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={calculator.variables.length >= 10}
                  onClick={() => patch({ variables: [...calculator.variables, { name: `v${calculator.variables.length + 1}`, label: '', unit: '' }] })}
                >
                  <Plus className="h-4 w-4" /> Tambah variabel
                </Button>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="block-formula">Rumus</Label>
                <Input id="block-formula" className="font-mono" value={calculator.formula} maxLength={500} required onChange={(event) => patch({ formula: event.target.value })} />
                <p className="text-xs text-muted-foreground">Pakai nama variabel, + − * / % ^, kurung, dan fungsi min, max, round(x, digit), abs, ceil, floor, sqrt.</p>
              </div>
              <div className="grid grid-cols-[1fr_6rem_6rem] gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="block-result-label">Label hasil</Label>
                  <Input id="block-result-label" value={calculator.resultLabel} maxLength={80} required onChange={(event) => patch({ resultLabel: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="block-result-unit">Satuan</Label>
                  <Input id="block-result-unit" value={calculator.resultUnit} maxLength={20} onChange={(event) => patch({ resultUnit: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="block-decimals">Desimal</Label>
                  <Input id="block-decimals" type="number" min={0} max={6} value={calculator.decimals} onChange={(event) => patch({ decimals: Number(event.target.value) })} />
                </div>
              </div>
              <div className="space-y-2 rounded-lg border p-3">
                <p className="text-xs font-semibold text-muted-foreground">Coba hitung</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {calculator.variables.map((variable) => (
                    <Input
                      key={variable.name}
                      aria-label={`Contoh ${variable.label || variable.name}`}
                      placeholder={variable.label || variable.name}
                      inputMode="decimal"
                      value={preview[variable.name] ?? ''}
                      onChange={(event) => setPreview((current) => ({ ...current, [variable.name]: event.target.value }))}
                    />
                  ))}
                </div>
                <p className="text-sm">
                  {calculator.resultLabel || 'Hasil'}: <strong>{formatCalculatorResult(calculator, evaluateCalculator(calculator, preview))}</strong>
                </p>
              </div>
            </div>
          )}

          {type === 'quiz' && (
            <div className="space-y-3">
              {quiz.questions.map((question, questionIndex) => {
                const updateQuestion = (next: Partial<typeof question>) =>
                  patch({ questions: quiz.questions.map((value, i) => (i === questionIndex ? { ...value, ...next } : value)) });
                return (
                  <div key={questionIndex} className="space-y-2 rounded-lg border p-3">
                    <div className="flex items-center justify-between gap-2">
                      <Label>Pertanyaan {questionIndex + 1}</Label>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Hapus pertanyaan"
                        disabled={quiz.questions.length <= 1}
                        onClick={() => patch({ questions: quiz.questions.filter((_, i) => i !== questionIndex) })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <Textarea rows={2} maxLength={500} required value={question.prompt} onChange={(event) => updateQuestion({ prompt: event.target.value })} />
                    {question.options.map((option, optionIndex) => (
                      <div key={optionIndex} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`quiz-correct-${questionIndex}`}
                          aria-label={`Jawaban benar: pilihan ${optionIndex + 1}`}
                          checked={question.correctIndex === optionIndex}
                          onChange={() => updateQuestion({ correctIndex: optionIndex })}
                        />
                        <Input
                          aria-label={`Pilihan ${optionIndex + 1}`}
                          value={option}
                          maxLength={300}
                          required
                          onChange={(event) => updateQuestion({ options: question.options.map((value, i) => (i === optionIndex ? event.target.value : value)) })}
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label="Hapus pilihan"
                          disabled={question.options.length <= 2}
                          onClick={() =>
                            updateQuestion({
                              options: question.options.filter((_, i) => i !== optionIndex),
                              correctIndex: (question.correctIndex ?? 0) >= optionIndex && (question.correctIndex ?? 0) > 0 ? (question.correctIndex ?? 0) - 1 : question.correctIndex,
                            })
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    <Button type="button" variant="outline" size="sm" disabled={question.options.length >= 6} onClick={() => updateQuestion({ options: [...question.options, ''] })}>
                      <Plus className="h-4 w-4" /> Tambah pilihan
                    </Button>
                    <Input placeholder="Penjelasan jawaban (opsional)" maxLength={1000} value={question.explanation ?? ''} onChange={(event) => updateQuestion({ explanation: event.target.value })} />
                  </div>
                );
              })}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={quiz.questions.length >= 20}
                onClick={() => patch({ questions: [...quiz.questions, { prompt: '', options: ['', ''], correctIndex: 0, explanation: '' }] })}
              >
                <Plus className="h-4 w-4" /> Tambah pertanyaan
              </Button>
              <p className="text-xs text-muted-foreground">Pilih tombol bulat di samping jawaban yang benar.</p>
            </div>
          )}

          {type === 'artifact' && (
            <div className="space-y-1.5">
              <Label htmlFor="block-artifact">Artefak yang ditampilkan</Label>
              {artifactKeys === null ? (
                <p className="text-sm text-muted-foreground">Memuat daftar artefak…</p>
              ) : artifactKeys.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Belum ada artefak keluaran. Tandai dulu blok di Chapter/Book sebelumnya dengan &ldquo;Kunci artefak keluaran&rdquo;.
                </p>
              ) : (
                <select
                  id="block-artifact"
                  required
                  value={artifact.artifactKey}
                  onChange={(event) => patch({ artifactKey: event.target.value })}
                  className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                >
                  <option value="">Pilih artefak…</option>
                  {artifactKeys.map((item) => (
                    <option key={`${item.key}-${item.bookJudul}-${item.chapterOrderIndex}`} value={item.key}>
                      {item.key} — {item.blockTitle} ({item.bookJudul}, Ch. {item.chapterOrderIndex})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {ARTIFACT_SOURCE_TYPES.includes(type) && (
            <div className="space-y-1.5 border-t pt-3">
              <Label htmlFor="block-artifact-key">Kunci artefak keluaran (opsional)</Label>
              <Input
                id="block-artifact-key"
                placeholder="mis. deal-maker.icp"
                maxLength={100}
                value={artifactKey}
                onChange={(event) => setArtifactKey(event.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
              />
              <p className="text-xs text-muted-foreground">
                Isi bila hasil blok ini dipakai lagi di buku berikutnya. Blok &ldquo;Artefak dari buku sebelumnya&rdquo; akan menampilkan isian pembaca dari blok ini.
              </p>
            </div>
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
