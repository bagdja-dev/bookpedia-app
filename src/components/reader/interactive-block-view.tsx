'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check, FileText, Link2, Loader2, Plus, RotateCcw, Send, Trash2, Upload, X } from 'lucide-react';

import { BlockValueSummary } from '@/components/reader/block-value-summary';
import { toast } from 'sonner';

import {
  BLOCK_TYPE_LABEL,
  evaluateCalculator,
  formatCalculatorResult,
  formatFileSize,
  type CalculatorConfig,
  type ChapterArtifact,
  type QuizConfig,
  RESPONSE_STATUS_LABEL,
  type AssignmentConfig,
  type BlockResponse,
  type BlockValue,
  type ChecklistConfig,
  type EvidenceConfig,
  type PublicInteractiveBlock,
  type ReaderBlockFile,
  type TextConfig,
  type WorksheetConfig,
} from '@/lib/interactive-blocks';
import type { BlockSaveState } from './use-block-responses';

const FIELD_CLASS =
  'w-full rounded-lg border border-[var(--reader-border)] bg-[var(--reader-bg,transparent)] px-3 py-2 text-sm text-[var(--reader-foreground)] outline-none focus:border-[var(--reader-terracotta)] disabled:opacity-60';
const BUTTON_CLASS =
  'inline-flex items-center gap-1.5 rounded-full border border-[var(--reader-border)] px-3 py-1.5 text-xs font-medium text-[var(--reader-foreground)] transition-colors hover:border-[var(--reader-terracotta)] hover:text-[var(--reader-terracotta)] disabled:opacity-50';
const PRIMARY_BUTTON_CLASS =
  'inline-flex items-center gap-1.5 rounded-full bg-[var(--reader-button-bg,var(--reader-terracotta))] px-4 py-2 text-sm font-medium text-[var(--reader-button-text,var(--reader-terracotta-foreground))] transition-opacity hover:opacity-90 disabled:opacity-50';

export interface InteractiveBlockViewProps {
  block: PublicInteractiveBlock;
  response: BlockResponse | undefined;
  value: BlockValue | undefined;
  saveState: BlockSaveState | undefined;
  /** Blok artefak: isian pembaca dari blok keluaran (buku sebelumnya). */
  artifact?: ChapterArtifact;
  /** false = belum login. */
  isLoggedIn: boolean;
  /** false = fitur dimatikan admin: tampil, tidak bisa diisi. */
  featureEnabled: boolean;
  loginHref: string;
  onChange: (value: BlockValue, immediate?: boolean) => void;
  onSubmit: () => Promise<void>;
  onUpload: (file: File) => Promise<ReaderBlockFile>;
  onOpenFile: (fileId: string) => void;
}

function SaveIndicator({ state }: { state: BlockSaveState | undefined }) {
  if (state === 'saving') return <span className="inline-flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Menyimpan…</span>;
  if (state === 'saved') return <span className="inline-flex items-center gap-1"><Check className="h-3 w-3" /> Tersimpan di Workbook</span>;
  if (state === 'error') return <span className="text-red-600">Gagal menyimpan</span>;
  return null;
}

function dueDateLabel(config: AssignmentConfig, response: BlockResponse | undefined): string | null {
  if (!config.dueDays) return null;
  const start = response ? new Date(response.startedAt) : new Date();
  const due = new Date(start.getTime() + config.dueDays * 24 * 60 * 60 * 1000);
  const formatted = due.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  return response ? `Tenggat ${formatted}` : `Tenggat ${config.dueDays} hari sejak mulai mengisi`;
}

/** Bukti: unggah file dan/atau tempel tautan (blok evidence & assignment). */
function EvidenceFields({
  config,
  value,
  knownFiles,
  disabled,
  onChange,
  onUpload,
  onOpenFile,
}: {
  config: EvidenceConfig;
  value: BlockValue;
  knownFiles: Map<string, ReaderBlockFile>;
  disabled: boolean;
  onChange: (value: BlockValue, immediate?: boolean) => void;
  onUpload: (file: File) => Promise<void>;
  onOpenFile: (fileId: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [linkDraft, setLinkDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const files = value.files ?? [];
  const links = value.links ?? [];

  return (
    <div className="space-y-3">
      {config.accept !== 'link' && (
        <div className="space-y-2">
          {files.map((fileId) => {
            const file = knownFiles.get(fileId);
            return (
              <div key={fileId} className="flex items-center gap-2 rounded-lg border border-[var(--reader-border)] px-3 py-2 text-sm">
                <FileText className="h-4 w-4 shrink-0 text-[var(--reader-muted)]" aria-hidden="true" />
                <button type="button" className="min-w-0 flex-1 truncate text-left hover:underline" onClick={() => onOpenFile(fileId)}>
                  {file?.fileName ?? 'File'}
                </button>
                {file && <span className="shrink-0 text-xs text-[var(--reader-muted)]">{formatFileSize(file.sizeBytes)}</span>}
                {!disabled && (
                  <button
                    type="button"
                    aria-label="Lepas file"
                    className="shrink-0 text-[var(--reader-muted)] hover:text-red-600"
                    onClick={() => onChange({ ...value, files: files.filter((id) => id !== fileId) }, true)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
          {!disabled && files.length < config.maxFiles && (
            <>
              <button type="button" className={BUTTON_CLASS} disabled={uploading} onClick={() => inputRef.current?.click()}>
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                {uploading ? 'Mengunggah…' : 'Unggah file'}
              </button>
              <input
                ref={inputRef}
                type="file"
                className="hidden"
                accept="image/jpeg,image/png,image/webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt"
                onChange={async (event) => {
                  const picked = event.target.files?.[0];
                  event.target.value = '';
                  if (!picked) return;
                  setUploading(true);
                  try {
                    await onUpload(picked);
                  } finally {
                    setUploading(false);
                  }
                }}
              />
              <p className="text-xs text-[var(--reader-muted)]">Gambar, PDF, Office, CSV, atau teks; maks 10MB. Maks {config.maxFiles} file.</p>
            </>
          )}
        </div>
      )}

      {config.accept !== 'file' && (
        <div className="space-y-2">
          {links.map((link) => (
            <div key={link} className="flex items-center gap-2 rounded-lg border border-[var(--reader-border)] px-3 py-2 text-sm">
              <Link2 className="h-4 w-4 shrink-0 text-[var(--reader-muted)]" aria-hidden="true" />
              <a href={link} target="_blank" rel="noopener nofollow ugc" className="min-w-0 flex-1 truncate hover:underline">
                {link}
              </a>
              {!disabled && (
                <button
                  type="button"
                  aria-label="Hapus tautan"
                  className="shrink-0 text-[var(--reader-muted)] hover:text-red-600"
                  onClick={() => onChange({ ...value, links: links.filter((item) => item !== link) }, true)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
          {!disabled && links.length < 10 && (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const link = linkDraft.trim();
                if (!/^https?:\/\//i.test(link)) {
                  toast.error('Tautan harus diawali http:// atau https://');
                  return;
                }
                onChange({ ...value, links: [...links, link] }, true);
                setLinkDraft('');
              }}
            >
              <input className={FIELD_CLASS} placeholder="https://…" value={linkDraft} onChange={(event) => setLinkDraft(event.target.value)} />
              <button type="submit" className={BUTTON_CLASS}>
                <Plus className="h-3.5 w-3.5" /> Tautan
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Satu blok interaktif di halaman baca (konten edukasi fase 3). Dirender lewat
 * portal ke `div[data-block-id]` di isi Chapter; teksnya dikecualikan dari
 * perhitungan offset highlight.
 */
export function InteractiveBlockView({
  block,
  response,
  value: rawValue,
  saveState,
  artifact,
  isLoggedIn,
  featureEnabled,
  loginHref,
  onChange,
  onSubmit,
  onUpload,
  onOpenFile,
}: InteractiveBlockViewProps) {
  const [submitting, setSubmitting] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<ReaderBlockFile[]>([]);
  const value: BlockValue = rawValue ?? {};
  const status = response?.status ?? 'draft';
  const quizGraded = block.type === 'quiz' && value.graded === true;
  const locked = (block.type === 'assignment' && (status === 'submitted' || status === 'reviewed')) || quizGraded;
  const disabled = !isLoggedIn || !featureEnabled || locked;
  const knownFiles = new Map([...(response?.files ?? []), ...uploadedFiles].map((file) => [file.id, file]));

  async function handleUpload(file: File) {
    try {
      const uploaded = await onUpload(file);
      setUploadedFiles((current) => [...current, uploaded]);
      onChange({ ...value, files: [...(value.files ?? []), uploaded.id] }, true);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Gagal mengunggah file.');
    }
  }

  let body: React.ReactNode = null;
  switch (block.type) {
    case 'checklist': {
      const config = block.config as ChecklistConfig;
      const checked = new Set(value.checked ?? []);
      body = (
        <ul className="space-y-2">
          {config.items.map((item, index) => (
            <li key={index}>
              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-[var(--reader-terracotta)]"
                  checked={checked.has(index)}
                  disabled={disabled}
                  onChange={(event) => {
                    const next = new Set(checked);
                    if (event.target.checked) next.add(index);
                    else next.delete(index);
                    onChange({ checked: [...next].sort((a, b) => a - b) }, true);
                  }}
                />
                <span className={checked.has(index) ? 'text-[var(--reader-muted)] line-through' : ''}>{item}</span>
              </label>
            </li>
          ))}
        </ul>
      );
      break;
    }
    case 'text': {
      const config = block.config as TextConfig;
      const text = value.text ?? '';
      body = (
        <div className="space-y-1">
          {config.hint && <p className="text-xs text-[var(--reader-muted)]">{config.hint}</p>}
          {config.multiline ? (
            <textarea
              className={`${FIELD_CLASS} min-h-28`}
              maxLength={config.maxLength}
              value={text}
              disabled={disabled}
              onChange={(event) => onChange({ text: event.target.value })}
            />
          ) : (
            <input className={FIELD_CLASS} maxLength={config.maxLength} value={text} disabled={disabled} onChange={(event) => onChange({ text: event.target.value })} />
          )}
          <p className="text-right text-xs text-[var(--reader-muted)]">
            {text.length}/{config.maxLength}
          </p>
        </div>
      );
      break;
    }
    case 'worksheet': {
      const config = block.config as WorksheetConfig;
      const rows = value.rows?.length ? value.rows : Array.from({ length: config.minRows }, () => ({}) as Record<string, string>);
      const updateCell = (rowIndex: number, key: string, cell: string) =>
        onChange({ rows: rows.map((row, i) => (i === rowIndex ? { ...row, [key]: cell } : row)) });
      body = (
        <div className="space-y-2">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[28rem] border-collapse text-sm">
              <thead>
                <tr>
                  {config.columns.map((column) => (
                    <th key={column.key} className="border border-[var(--reader-border)] px-2 py-1.5 text-left font-semibold">
                      {column.label}
                    </th>
                  ))}
                  {!disabled && <th className="w-8 border border-[var(--reader-border)]" aria-label="Aksi" />}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {config.columns.map((column) => (
                      <td key={column.key} className="border border-[var(--reader-border)] p-0">
                        <input
                          aria-label={`${column.label} baris ${rowIndex + 1}`}
                          inputMode={column.type === 'number' ? 'decimal' : undefined}
                          className="w-full bg-transparent px-2 py-1.5 outline-none focus:bg-[color-mix(in_srgb,var(--reader-terracotta)_8%,transparent)] disabled:opacity-60"
                          value={row[column.key] ?? ''}
                          disabled={disabled}
                          onChange={(event) => updateCell(rowIndex, column.key, event.target.value)}
                        />
                      </td>
                    ))}
                    {!disabled && (
                      <td className="border border-[var(--reader-border)] text-center">
                        <button
                          type="button"
                          aria-label={`Hapus baris ${rowIndex + 1}`}
                          disabled={rows.length <= config.minRows}
                          className="p-1 text-[var(--reader-muted)] hover:text-red-600 disabled:opacity-30"
                          onClick={() => onChange({ rows: rows.filter((_, i) => i !== rowIndex) }, true)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!disabled && rows.length < config.maxRows && (
            <button type="button" className={BUTTON_CLASS} onClick={() => onChange({ rows: [...rows, {}] }, true)}>
              <Plus className="h-3.5 w-3.5" /> Tambah baris
            </button>
          )}
        </div>
      );
      break;
    }
    case 'evidence':
      body = (
        <EvidenceFields
          config={block.config as EvidenceConfig}
          value={value}
          knownFiles={knownFiles}
          disabled={disabled}
          onChange={onChange}
          onUpload={handleUpload}
          onOpenFile={onOpenFile}
        />
      );
      break;
    case 'calculator': {
      const config = block.config as CalculatorConfig;
      const inputs = value.inputs ?? {};
      const result = evaluateCalculator(config, inputs);
      body = (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            {config.variables.map((variable) => (
              <label key={variable.name} className="space-y-1 text-sm">
                <span className="text-[var(--reader-muted)]">
                  {variable.label}
                  {variable.unit && ` (${variable.unit})`}
                </span>
                <input
                  inputMode="decimal"
                  className={FIELD_CLASS}
                  value={inputs[variable.name] ?? ''}
                  disabled={disabled}
                  onChange={(event) => onChange({ inputs: { ...inputs, [variable.name]: event.target.value } })}
                />
              </label>
            ))}
          </div>
          <div className="rounded-lg bg-[color-mix(in_srgb,var(--reader-terracotta)_8%,transparent)] px-4 py-3">
            <p className="text-xs text-[var(--reader-muted)]">{config.resultLabel}</p>
            <p className="text-xl font-semibold tabular-nums">{formatCalculatorResult(config, result)}</p>
          </div>
        </div>
      );
      break;
    }
    case 'quiz': {
      const config = block.config as QuizConfig;
      const answers = value.answers ?? [];
      const result = response?.quizResult ?? null;
      const allAnswered = config.questions.every((_, index) => answers[index] !== null && answers[index] !== undefined);
      body = (
        <div className="space-y-4">
          {config.questions.map((question, questionIndex) => {
            const outcome = result?.items[questionIndex];
            return (
              <fieldset key={questionIndex} className="space-y-2">
                <legend className="text-sm font-medium">
                  {questionIndex + 1}. {question.prompt}
                </legend>
                {question.options.map((option, optionIndex) => {
                  const chosen = answers[questionIndex] === optionIndex;
                  const isCorrect = outcome && outcome.correctIndex === optionIndex;
                  return (
                    <label
                      key={optionIndex}
                      className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                        outcome ? (isCorrect ? 'border-green-600' : chosen ? 'border-red-600' : 'border-[var(--reader-border)]') : 'border-[var(--reader-border)]'
                      }`}
                    >
                      <input
                        type="radio"
                        className="mt-0.5 accent-[var(--reader-terracotta)]"
                        name={`quiz-${block.id}-${questionIndex}`}
                        checked={chosen}
                        disabled={disabled}
                        onChange={() => {
                          const next = config.questions.map((_, i) => (i === questionIndex ? optionIndex : (answers[i] ?? null)));
                          onChange({ answers: next, graded: false }, true);
                        }}
                      />
                      <span className="flex-1">{option}</span>
                      {outcome && isCorrect && <Check className="h-4 w-4 shrink-0 text-green-600" aria-label="Jawaban benar" />}
                      {outcome && chosen && !isCorrect && <X className="h-4 w-4 shrink-0 text-red-600" aria-label="Jawaban Anda" />}
                    </label>
                  );
                })}
                {outcome?.explanation && <p className="text-xs text-[var(--reader-muted)]">{outcome.explanation}</p>}
              </fieldset>
            );
          })}
          {isLoggedIn && featureEnabled && (
            <div className="flex flex-wrap items-center gap-3">
              {quizGraded ? (
                <>
                  {result && (
                    <p className="text-sm font-semibold">
                      Skor {result.score}/{result.total}
                    </p>
                  )}
                  <button type="button" className={BUTTON_CLASS} onClick={() => onChange({ answers: config.questions.map(() => null), graded: false }, true)}>
                    <RotateCcw className="h-3.5 w-3.5" /> Ulangi
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={PRIMARY_BUTTON_CLASS}
                  disabled={!allAnswered}
                  onClick={() => onChange({ answers: config.questions.map((_, i) => answers[i] ?? null), graded: true }, true)}
                >
                  <Check className="h-4 w-4" /> Periksa jawaban
                </button>
              )}
            </div>
          )}
        </div>
      );
      break;
    }
    case 'artifact': {
      const source = artifact?.source;
      const location = artifact?.sourceLocation;
      const sourceBook = artifact?.sourceBook;
      body = !isLoggedIn ? (
        <p className="text-sm text-[var(--reader-muted)]">Masuk untuk melihat hasil kerja Anda dari buku sebelumnya.</p>
      ) : source ? (
        <div className="space-y-2">
          <p className="text-xs text-[var(--reader-muted)]">
            Dari {source.book.judul}, Chapter {source.chapter.orderIndex}: <span className="font-medium">{source.blockTitle}</span>
          </p>
          <BlockValueSummary type={source.blockType} config={source.blockConfig} value={source.value} files={source.files} onOpenFile={onOpenFile} />
          <Link href={`/book/${encodeURIComponent(source.book.slug)}/chapter/${source.chapter.orderIndex}`} className={BUTTON_CLASS}>
            Ubah di {source.book.judul} <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <div className="space-y-2 text-sm">
          <p className="text-[var(--reader-muted)]">Anda belum mengisi bagian ini di buku sebelumnya.</p>
          {location && sourceBook && (
            <Link href={`/book/${encodeURIComponent(sourceBook.slug)}/chapter/${location.orderIndex}`} className={BUTTON_CLASS}>
              Isi dulu di {sourceBook.judul}, Chapter {location.orderIndex} <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      );
      break;
    }
    case 'assignment': {
      const config = block.config as AssignmentConfig;
      const due = dueDateLabel(config, response);
      body = (
        <div className="space-y-3">
          <p className="whitespace-pre-line text-sm">{config.instruction}</p>
          {(config.target || due) && (
            <p className="text-xs text-[var(--reader-muted)]">
              {[config.target && `Target: ${config.target}`, due].filter(Boolean).join(' · ')}
            </p>
          )}
          {response?.feedback && (
            <div className="rounded-lg border border-[var(--reader-border)] bg-[color-mix(in_srgb,var(--reader-terracotta)_6%,transparent)] px-3 py-2 text-sm">
              <p className="text-xs font-semibold">Masukan penulis</p>
              <p className="whitespace-pre-line">{response.feedback}</p>
            </div>
          )}
          <textarea
            aria-label="Laporan tugas"
            placeholder="Tulis laporan: apa yang Anda lakukan, hasilnya, dan apa yang Anda pelajari."
            className={`${FIELD_CLASS} min-h-32`}
            maxLength={10000}
            value={value.text ?? ''}
            disabled={disabled}
            onChange={(event) => onChange({ ...value, text: event.target.value })}
          />
          <EvidenceFields
            config={config}
            value={value}
            knownFiles={knownFiles}
            disabled={disabled}
            onChange={onChange}
            onUpload={handleUpload}
            onOpenFile={onOpenFile}
          />
          {config.requireEvidence && <p className="text-xs text-[var(--reader-muted)]">Bukti wajib dilampirkan.</p>}
          {!disabled && (status === 'draft' || status === 'revision_requested') && (
            <button
              type="button"
              className={PRIMARY_BUTTON_CLASS}
              disabled={submitting}
              onClick={async () => {
                setSubmitting(true);
                try {
                  await onSubmit();
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {status === 'revision_requested' ? 'Kirim ulang ke penulis' : 'Kirim ke penulis'}
            </button>
          )}
        </div>
      );
      break;
    }
  }

  return (
    <div
      contentEditable={false}
      className="not-prose my-6 space-y-3 rounded-xl border border-[var(--reader-border)] bg-[var(--reader-surface)] p-4 font-sans text-[var(--reader-foreground)] sm:p-5"
      style={{ textIndent: 0, lineHeight: 1.5, fontSize: '0.95rem' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--reader-terracotta)]">{BLOCK_TYPE_LABEL[block.type]}</p>
          <p className="font-semibold">{block.title}</p>
        </div>
        {block.type === 'assignment' && response && (
          <span className="shrink-0 rounded-full border border-[var(--reader-border)] px-2.5 py-0.5 text-xs">{RESPONSE_STATUS_LABEL[status]}</span>
        )}
      </div>

      {body}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--reader-muted)]">
        {block.type === 'artifact' ? (
          <span>Hasil kerja Anda dari buku sebelumnya (estafet artefak).</span>
        ) : !isLoggedIn ? (
          <Link href={loginHref} className="font-medium text-[var(--reader-terracotta)] hover:underline">
            Masuk untuk mengisi — isian tersimpan di Workbook Anda
          </Link>
        ) : !featureEnabled ? (
          <span>Blok interaktif sedang dinonaktifkan di Platform ini.</span>
        ) : (
          <span>Isian hanya terlihat oleh Anda{block.type === 'assignment' ? ', kecuali tugas yang Anda kirim ke penulis' : ''}.</span>
        )}
        <SaveIndicator state={saveState} />
      </div>
    </div>
  );
}
