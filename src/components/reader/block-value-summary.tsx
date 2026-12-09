'use client';

import { Check, FileText, Link2, X } from 'lucide-react';

import {
  evaluateCalculator,
  formatCalculatorResult,
  formatFileSize,
  type BlockConfig,
  type BlockValue,
  type CalculatorConfig,
  type ChecklistConfig,
  type InteractiveBlockType,
  type QuizConfig,
  type QuizResult,
  type ReaderBlockFile,
  type WorksheetConfig,
} from '@/lib/interactive-blocks';

interface Props {
  type: InteractiveBlockType;
  config: BlockConfig;
  value: BlockValue;
  files: ReaderBlockFile[];
  feedback?: string | null;
  quizResult?: QuizResult | null;
  onOpenFile: (fileId: string) => void;
}

const EMPTY = <p className="text-sm text-[var(--reader-muted)]">Belum diisi.</p>;

/**
 * Tampilan read-only isian blok interaktif — dipakai Workbook dan blok artefak
 * (isian dari buku sebelumnya). Konten edukasi fase 3–4.
 */
export function BlockValueSummary({ type, config, value, files, feedback, quizResult, onOpenFile }: Props) {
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

  switch (type) {
    case 'checklist': {
      const checked = new Set(value.checked ?? []);
      return (
        <ul className="space-y-1 text-sm">
          {(config as ChecklistConfig).items.map((label, index) => (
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
      return value.text ? <p className="whitespace-pre-line text-sm">{value.text}</p> : EMPTY;
    case 'worksheet': {
      const sheet = config as WorksheetConfig;
      const rows = (value.rows ?? []).filter((row) => Object.values(row).some((cell) => cell?.trim()));
      if (rows.length === 0) return EMPTY;
      return (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[24rem] border-collapse text-sm">
            <thead>
              <tr>
                {sheet.columns.map((column) => (
                  <th key={column.key} className="border border-[var(--reader-border)] px-2 py-1.5 text-left font-semibold">
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {sheet.columns.map((column) => (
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
    case 'calculator': {
      const calculator = config as CalculatorConfig;
      const inputs = value.inputs ?? {};
      if (!Object.values(inputs).some((cell) => cell?.trim())) return EMPTY;
      return (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {calculator.variables.map((variable) => (
            <div key={variable.name} className="contents">
              <dt className="text-[var(--reader-muted)]">{variable.label}</dt>
              <dd>
                {inputs[variable.name] || '—'} {variable.unit}
              </dd>
            </div>
          ))}
          <dt className="font-semibold">{calculator.resultLabel}</dt>
          <dd className="font-semibold">{formatCalculatorResult(calculator, evaluateCalculator(calculator, inputs))}</dd>
        </dl>
      );
    }
    case 'quiz': {
      const quiz = config as QuizConfig;
      if (!quizResult) {
        const answered = (value.answers ?? []).filter((answer) => answer !== null).length;
        return <p className="text-sm text-[var(--reader-muted)]">{answered ? `${answered} dari ${quiz.questions.length} dijawab, belum diperiksa.` : 'Belum dikerjakan.'}</p>;
      }
      return (
        <div className="space-y-1 text-sm">
          <p className="font-semibold">
            Skor {quizResult.score}/{quizResult.total}
          </p>
          <ol className="list-decimal space-y-0.5 pl-5">
            {quiz.questions.map((question, index) => (
              <li key={index} className="flex items-start gap-1.5">
                {quizResult.items[index]?.correct ? (
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-600" aria-label="Benar" />
                ) : (
                  <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-label="Salah" />
                )}
                <span>{question.prompt}</span>
              </li>
            ))}
          </ol>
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
          {feedback && (
            <div className="rounded-lg border border-[var(--reader-border)] px-3 py-2 text-sm">
              <p className="text-xs font-semibold">Masukan penulis</p>
              <p className="whitespace-pre-line">{feedback}</p>
            </div>
          )}
        </div>
      );
    case 'artifact':
      return null;
  }
}
