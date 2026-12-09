import { compileFormula } from '@/lib/formula';

/**
 * Tipe & label blok interaktif (konten edukasi fase 3,
 * plan/bookpedia/educational-content-plan.md §7). Sinkron dengan bookpedia-api
 * `src/common/interactive-block/block-schema.ts` dan DTO `interactive-blocks/dto`.
 */
export type InteractiveBlockType =
  | 'checklist'
  | 'text'
  | 'worksheet'
  | 'evidence'
  | 'assignment'
  | 'calculator'
  | 'quiz'
  | 'artifact';
export type BlockResponseStatus = 'draft' | 'submitted' | 'reviewed' | 'revision_requested';
export type EvidenceAccept = 'file' | 'link' | 'both';

export const INTERACTIVE_BLOCK_TYPES: InteractiveBlockType[] = [
  'checklist',
  'text',
  'worksheet',
  'evidence',
  'assignment',
  'calculator',
  'quiz',
  'artifact',
];
/** Jenis yang boleh jadi artefak keluaran (dipakai ulang di buku berikutnya). */
export const ARTIFACT_SOURCE_TYPES: InteractiveBlockType[] = ['checklist', 'text', 'worksheet', 'evidence', 'calculator'];

export const BLOCK_TYPE_LABEL: Record<InteractiveBlockType, string> = {
  checklist: 'Checklist',
  text: 'Isian',
  worksheet: 'Worksheet',
  evidence: 'Unggah bukti',
  assignment: 'Tugas Lapangan',
  calculator: 'Kalkulator',
  quiz: 'Kuis',
  artifact: 'Artefak dari buku sebelumnya',
};

export const RESPONSE_STATUS_LABEL: Record<BlockResponseStatus, string> = {
  draft: 'Draf',
  submitted: 'Terkirim',
  reviewed: 'Diterima',
  revision_requested: 'Perlu revisi',
};

export interface ChecklistConfig {
  items: string[];
}
export interface TextConfig {
  hint: string;
  multiline: boolean;
  maxLength: number;
}
export interface WorksheetColumn {
  key: string;
  label: string;
  type: 'text' | 'number';
}
export interface WorksheetConfig {
  columns: WorksheetColumn[];
  minRows: number;
  maxRows: number;
}
export interface EvidenceConfig {
  accept: EvidenceAccept;
  maxFiles: number;
}
export interface AssignmentConfig {
  instruction: string;
  target: string;
  dueDays: number | null;
  requireEvidence: boolean;
  accept: EvidenceAccept;
  maxFiles: number;
}
export interface CalculatorVariable {
  name: string;
  label: string;
  unit: string;
}
export interface CalculatorConfig {
  variables: CalculatorVariable[];
  formula: string;
  resultLabel: string;
  resultUnit: string;
  decimals: number;
}
/** Di Studio berisi kunci jawaban; untuk pembaca hanya `prompt` & `options`. */
export interface QuizQuestion {
  prompt: string;
  options: string[];
  correctIndex?: number;
  explanation?: string;
}
export interface QuizConfig {
  questions: QuizQuestion[];
}
export interface ArtifactConfig {
  artifactKey: string;
}
export interface QuizResult {
  score: number;
  total: number;
  items: Array<{ correct: boolean; correctIndex: number; explanation: string }>;
}
export type BlockConfig =
  | ChecklistConfig
  | TextConfig
  | WorksheetConfig
  | EvidenceConfig
  | AssignmentConfig
  | CalculatorConfig
  | QuizConfig
  | ArtifactConfig;

export interface PublicInteractiveBlock {
  id: string;
  type: InteractiveBlockType;
  title: string;
  config: BlockConfig;
}

export interface StudioInteractiveBlock extends PublicInteractiveBlock {
  artifactKey: string | null;
  isOrphaned: boolean;
  responseCount: number;
  submittedCount: number;
}

export interface ReaderBlockFile {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

/** Isian pembaca — bentuk `value` bergantung jenis blok. */
export interface BlockValue {
  checked?: number[];
  text?: string;
  rows?: Array<Record<string, string>>;
  files?: string[];
  links?: string[];
  /** Kalkulator: nilai per nama variabel. */
  inputs?: Record<string, string>;
  /** Kuis: indeks pilihan per pertanyaan + sudah diperiksa atau belum. */
  answers?: Array<number | null>;
  graded?: boolean;
}

export interface BlockResponse {
  blockId: string;
  value: BlockValue;
  status: BlockResponseStatus;
  submittedAt: string | null;
  feedback: string | null;
  reviewedAt: string | null;
  startedAt: string;
  updatedAt: string;
  files: ReaderBlockFile[];
  quizResult?: QuizResult | null;
}

export interface WorkbookItem extends BlockResponse {
  blockType: InteractiveBlockType;
  blockTitle: string;
  blockConfig: BlockConfig;
  isOrphaned: boolean;
  artifactKey: string | null;
  chapter: { id: string; judul: string; orderIndex: number };
  book: { id: string; judul: string; slug: string };
}

export interface ChapterArtifact {
  blockId: string;
  artifactKey: string;
  source: {
    blockId: string;
    blockType: InteractiveBlockType;
    blockTitle: string;
    blockConfig: BlockConfig;
    value: BlockValue;
    files: ReaderBlockFile[];
    updatedAt: string;
    chapter: { id: string; judul: string; orderIndex: number };
    book: { id: string; judul: string; slug: string };
  } | null;
  sourceLocation: { id: string; judul: string; orderIndex: number } | null;
  sourceBook: { id: string; judul: string; slug: string } | null;
}

export interface LibraryArtifactKey {
  key: string;
  blockTitle: string;
  blockType: InteractiveBlockType;
  bookJudul: string;
  chapterOrderIndex: number;
  chapterJudul: string;
}

export interface AssignmentListItem {
  responseId: string;
  status: BlockResponseStatus;
  submittedAt: string | null;
  reviewedAt: string | null;
  blockTitle: string;
  reader: { userId: string; displayName: string | null; avatarUrl: string | null };
  chapter: { id: string; judul: string; orderIndex: number };
  book: { id: string; judul: string; slug: string };
}

export interface AssignmentDetail extends AssignmentListItem {
  value: BlockValue;
  blockConfig: AssignmentConfig;
  feedback: string | null;
  files: ReaderBlockFile[];
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Hitung hasil kalkulator di browser (rumus sudah divalidasi server saat disimpan penulis). */
export function evaluateCalculator(config: CalculatorConfig, inputs: Record<string, string> | undefined): number | null {
  const values: Record<string, number> = {};
  for (const variable of config.variables) {
    const raw = (inputs?.[variable.name] ?? '').replace(',', '.').trim();
    if (!raw) return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return null;
    values[variable.name] = parsed;
  }
  try {
    const result = compileFormula(config.formula).evaluate(values);
    return Number.isFinite(result) ? result : null;
  } catch {
    return null;
  }
}

export function formatCalculatorResult(config: CalculatorConfig, result: number | null): string {
  if (result === null) return '—';
  const formatted = result.toLocaleString('id-ID', { minimumFractionDigits: config.decimals, maximumFractionDigits: config.decimals });
  return config.resultUnit ? `${formatted} ${config.resultUnit}` : formatted;
}
