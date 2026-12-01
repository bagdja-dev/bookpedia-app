/**
 * Tipe & label blok interaktif (konten edukasi fase 3,
 * plan/bookpedia/educational-content-plan.md §7). Sinkron dengan bookpedia-api
 * `src/common/interactive-block/block-schema.ts` dan DTO `interactive-blocks/dto`.
 */
export type InteractiveBlockType = 'checklist' | 'text' | 'worksheet' | 'evidence' | 'assignment';
export type BlockResponseStatus = 'draft' | 'submitted' | 'reviewed' | 'revision_requested';
export type EvidenceAccept = 'file' | 'link' | 'both';

export const INTERACTIVE_BLOCK_TYPES: InteractiveBlockType[] = ['checklist', 'text', 'worksheet', 'evidence', 'assignment'];

export const BLOCK_TYPE_LABEL: Record<InteractiveBlockType, string> = {
  checklist: 'Checklist',
  text: 'Isian',
  worksheet: 'Worksheet',
  evidence: 'Unggah bukti',
  assignment: 'Tugas Lapangan',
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
export type BlockConfig = ChecklistConfig | TextConfig | WorksheetConfig | EvidenceConfig | AssignmentConfig;

export interface PublicInteractiveBlock {
  id: string;
  type: InteractiveBlockType;
  title: string;
  config: BlockConfig;
}

export interface StudioInteractiveBlock extends PublicInteractiveBlock {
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
}

export interface WorkbookItem extends BlockResponse {
  blockType: InteractiveBlockType;
  blockTitle: string;
  blockConfig: BlockConfig;
  isOrphaned: boolean;
  chapter: { id: string; judul: string; orderIndex: number };
  book: { id: string; judul: string; slug: string };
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
