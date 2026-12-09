'use client';

import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import { Image } from '@tiptap/extension-image';
import { Placeholder } from '@tiptap/extension-placeholder';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import { Underline } from '@tiptap/extension-underline';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Clapperboard,
  SquareCode,
  LayoutTemplate,
  Puzzle,
  Youtube,
  Settings2,
  Loader2,
  Paperclip,
  SquareDashed,
  ImagePlus,
  Link2,
  Table as TableIcon,
  Trash2,
  TriangleAlert,
  Unlink,
} from 'lucide-react';

import {
  Attachment,
  Callout,
  CALLOUT_KINDS,
  CALLOUT_LABEL,
  ChapterVideoNode,
  InteractiveBlockNode,
  parseYoutubeId,
  YoutubeEmbedNode,
  type CalloutKind,
} from '@/components/editor/chapter-blocks';
import { InteractiveBlockDialog, type BlockDraft } from '@/components/editor/interactive-block-dialog';
import { TableMenu } from '@/components/editor/table-menu';
import {
  BLOCK_TYPE_LABEL,
  INTERACTIVE_BLOCK_TYPES,
  type InteractiveBlockType,
  type LibraryArtifactKey,
  type StudioInteractiveBlock,
} from '@/lib/interactive-blocks';
import { ImageInsertDialog, TextPromptDialog, validateLinkHref } from '@/components/editor/chapter-media-dialogs';
import { hasLockedNodes, LockedContent, stripDisabledPastedHtml } from '@/components/editor/locked-content-extension';
import { CODE_LANGUAGES, DEFAULT_CODE_LANGUAGE, lowlight } from '@/lib/code-highlight';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

/** Fitur Konten Chapter dari Pengaturan Platform (admin). Default semua OFF. */
export interface ChapterContentFeatures {
  image: boolean;
  table: boolean;
  link: boolean;
  /** Fase 2 — template bab + kotak berlabel (callout). */
  structure: boolean;
  /** Fase 2 — lampiran file. */
  attachment: boolean;
  /** Fase 3 — blok interaktif. */
  interactive: boolean;
  /** Fase 4 — video unggahan & embed YouTube. */
  video: boolean;
}

export interface UploadedVideo {
  id: string;
  fileName: string;
  posterUrl: string | null;
}

/** API blok interaktif Chapter yang sedang diedit (Studio). */
export interface ChapterBlockApi {
  list: () => Promise<StudioInteractiveBlock[]>;
  create: (draft: BlockDraft) => Promise<StudioInteractiveBlock>;
  update: (id: string, draft: BlockDraft) => Promise<StudioInteractiveBlock>;
  /** Fase 4 — artefak keluaran di Studio (untuk blok artefak masukan). */
  artifactKeys: () => Promise<LibraryArtifactKey[]>;
}

export interface UploadedAttachment {
  id: string;
  fileName: string;
  sizeBytes: number;
}

export interface ChapterTemplateSection {
  title: string;
  hint: string;
}

const NO_FEATURES: ChapterContentFeatures = {
  image: false,
  table: false,
  link: false,
  structure: false,
  attachment: false,
  interactive: false,
  video: false,
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}

function templateToHtml(sections: ChapterTemplateSection[]): string {
  return sections.map((section) => `<h2>${escapeHtml(section.title)}</h2><p>${escapeHtml(section.hint)}</p>`).join('');
}

/**
 * Editor Chapter — pola di-port dari
 * `app/auction-market/bagdja-auction-web/components/rich-text-editor.tsx`
 * (versi shadcn/Tailwind, bukan HeroUI seperti `bagdja-website-admin`).
 * Toolbar dasar sengaja minimal (bold/italic/underline, heading, list,
 * undo/redo) — Chapter novel itu prosa panjang (plan/bookpedia/overview.md §8.1).
 * Gambar/tabel/tautan hanya muncul bila admin Platform menyalakannya
 * (plan/bookpedia/educational-content-plan.md §3). Fitur yang dimatikan
 * setelah terlanjur dipakai: elemennya terkunci, hanya bisa dihapus (E-D3).
 */
const EDITOR_CONTENT_CLASS =
  // `reading-text` = tipografi bacaan Platform, supaya yang ditulis penulis sama dengan yang dibaca.
  'reading-text min-h-[60vh] px-4 pt-4 pb-[35rem] sm:px-8 sm:pt-6 sm:pb-[35rem] text-foreground outline-none ' +
  '[&_p.is-editor-empty:first-child]:before:pointer-events-none [&_p.is-editor-empty:first-child]:before:float-left ' +
  '[&_p.is-editor-empty:first-child]:before:h-0 [&_p.is-editor-empty:first-child]:before:text-muted-foreground ' +
  '[&_p.is-editor-empty:first-child]:before:content-[attr(data-placeholder)] ' +
  '[&_h1]:mb-3 [&_h1]:mt-5 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mb-1 [&_h3]:mt-3 [&_h3]:text-lg [&_h3]:font-semibold ' +
  '[&_li]:ml-4 [&_ol]:list-decimal [&_ul]:list-disc';

function countWords(text: string): number {
  const normalized = text.trim();
  return normalized ? normalized.split(/\s+/u).length : 0;
}

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  /** Fitur media yang diizinkan Platform. Default semua OFF. */
  features?: ChapterContentFeatures;
  /** Template anatomi bab Platform (fitur struktur). */
  template?: ChapterTemplateSection[];
  /** Unggah lampiran ke Chapter yang sedang diedit (fitur lampiran). */
  onUploadAttachment?: (file: File) => Promise<UploadedAttachment>;
  /** Blok interaktif Chapter yang sedang diedit (fitur blok interaktif). */
  blockApi?: ChapterBlockApi;
  /** Unggah video ke Chapter yang sedang diedit (fitur video). `onProgress` 0–100. */
  onUploadVideo?: (file: File, onProgress: (percent: number) => void) => Promise<UploadedVideo>;
}

function ToolbarSeparator() {
  return <span className="mx-0.5 w-px self-stretch bg-border" />;
}

function ToolbarButton({
  onClick,
  active,
  disabled,
  title,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        'min-w-[2rem] rounded-md px-2 py-1 text-xs font-semibold transition-colors disabled:opacity-40',
        active
          ? 'bg-primary text-primary-foreground'
          : 'text-muted-foreground hover:bg-background hover:text-foreground'
      )}
    >
      {children}
    </button>
  );
}

interface MediaToolbarProps {
  editor: Editor;
  disabled: boolean;
  features: ChapterContentFeatures;
  onPickImage: () => void;
  onEditLink: () => void;
  onEditAlt: () => void;
  onInsertTemplate?: () => void;
  onPickAttachment?: () => void;
  uploadingAttachment: boolean;
  onAddBlock?: (type: InteractiveBlockType) => void;
  onConfigureBlock?: () => void;
  onPickVideo?: () => void;
  videoProgress: number | null;
  onAddYoutube?: () => void;
}

/** Tombol media (sesuai fitur Platform) + tombol kontekstual saat kursor di tabel/gambar/tautan. */
function MediaToolbarButtons({
  editor,
  disabled,
  features,
  onPickImage,
  onEditLink,
  onEditAlt,
  onInsertTemplate,
  onPickAttachment,
  uploadingAttachment,
  onAddBlock,
  onConfigureBlock,
  onPickVideo,
  videoProgress,
  onAddYoutube,
}: MediaToolbarProps) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      inTable: current.isActive('table'),
      onImage: current.isActive('image'),
      onLink: current.isActive('link'),
      inCallout: current.isActive('callout'),
      calloutKind: (current.getAttributes('callout').kind as CalloutKind | undefined) ?? null,
      onAttachment: current.isActive('attachment'),
      onBlock: current.isActive('interactiveBlock'),
      onVideo: current.isActive('chapterVideo') || current.isActive('youtubeEmbed'),
    }),
  });
  const anyFeature =
    features.image || features.table || features.link || features.structure || features.attachment || features.interactive || features.video;
  if (
    !anyFeature &&
    !state.inTable &&
    !state.onImage &&
    !state.onLink &&
    !state.inCallout &&
    !state.onAttachment &&
    !state.onBlock &&
    !state.onVideo
  ) {
    return null;
  }

  return (
    <>
      <ToolbarSeparator />
      {features.structure && onInsertTemplate && (
        <ToolbarButton title="Sisipkan template anatomi bab" disabled={disabled} onClick={onInsertTemplate}>
          <LayoutTemplate className="h-3.5 w-3.5" />
        </ToolbarButton>
      )}
      {features.structure && (
        <select
          aria-label="Kotak berlabel"
          title="Kotak berlabel: tandai jenis informasi"
          disabled={disabled}
          value={state.inCallout ? (state.calloutKind ?? '') : ''}
          onMouseDown={(event) => event.stopPropagation()}
          onChange={(event) => {
            const kind = event.target.value as CalloutKind | '';
            if (kind) editor.chain().focus().setCallout(kind).run();
          }}
          className="h-7 rounded-md border bg-background px-1.5 text-xs text-muted-foreground disabled:opacity-40"
        >
          <option value="">{state.inCallout ? 'Ganti label…' : 'Kotak berlabel…'}</option>
          {CALLOUT_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {CALLOUT_LABEL[kind]}
            </option>
          ))}
        </select>
      )}
      {state.inCallout && (
        <ToolbarButton title="Lepas kotak berlabel (teks tetap)" disabled={disabled} onClick={() => editor.chain().focus().unsetCallout().run()}>
          <SquareDashed className="h-3.5 w-3.5" />
        </ToolbarButton>
      )}
      {features.attachment && onPickAttachment && (
        <ToolbarButton title="Lampirkan file" disabled={disabled || uploadingAttachment} onClick={onPickAttachment}>
          {uploadingAttachment ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Paperclip className="h-3.5 w-3.5" />}
        </ToolbarButton>
      )}
      {features.interactive && onAddBlock && (
        <label className="flex items-center gap-1 text-muted-foreground" title="Sisipkan blok interaktif">
          <Puzzle className="h-3.5 w-3.5" aria-hidden="true" />
          <select
            aria-label="Sisipkan blok interaktif"
            disabled={disabled}
            value=""
            onMouseDown={(event) => event.stopPropagation()}
            onChange={(event) => {
              const type = event.target.value as InteractiveBlockType | '';
              if (type) onAddBlock(type);
            }}
            className="h-7 rounded-md border bg-background px-1.5 text-xs disabled:opacity-40"
          >
            <option value="">Blok interaktif…</option>
            {INTERACTIVE_BLOCK_TYPES.map((type) => (
              <option key={type} value={type}>
                {BLOCK_TYPE_LABEL[type]}
              </option>
            ))}
          </select>
        </label>
      )}
      {state.onBlock && (
        <>
          {features.interactive && onConfigureBlock && (
            <ToolbarButton title="Atur blok" disabled={disabled} onClick={onConfigureBlock}>
              <Settings2 className="h-3.5 w-3.5" />
            </ToolbarButton>
          )}
          <ToolbarButton title="Hapus blok (isian pembaca tetap tersimpan)" disabled={disabled} onClick={() => editor.chain().focus().deleteSelection().run()}>
            <Trash2 className="h-3.5 w-3.5" />
          </ToolbarButton>
        </>
      )}
      {features.video && onPickVideo && (
        <ToolbarButton title="Unggah video (MP4/WebM, disimpan privat)" disabled={disabled || videoProgress !== null} onClick={onPickVideo}>
          {videoProgress !== null ? <span className="tabular-nums">{videoProgress}%</span> : <Clapperboard className="h-3.5 w-3.5" />}
        </ToolbarButton>
      )}
      {features.video && onAddYoutube && (
        <ToolbarButton title="Sematkan video YouTube" disabled={disabled} onClick={onAddYoutube}>
          <Youtube className="h-3.5 w-3.5" />
        </ToolbarButton>
      )}
      {state.onVideo && (
        <ToolbarButton title="Hapus video" disabled={disabled} onClick={() => editor.chain().focus().deleteSelection().run()}>
          <Trash2 className="h-3.5 w-3.5" />
        </ToolbarButton>
      )}
      {state.onAttachment && (
        <ToolbarButton title="Hapus lampiran" disabled={disabled} onClick={() => editor.chain().focus().deleteSelection().run()}>
          <Trash2 className="h-3.5 w-3.5" />
        </ToolbarButton>
      )}
      {features.image && (
        <ToolbarButton title="Sisipkan gambar" disabled={disabled} onClick={onPickImage}>
          <ImagePlus className="h-3.5 w-3.5" />
        </ToolbarButton>
      )}
      {features.table && (
        <ToolbarButton
          title="Sisipkan tabel"
          disabled={disabled || state.inTable}
          onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        >
          <TableIcon className="h-3.5 w-3.5" />
        </ToolbarButton>
      )}
      {features.link && (
        <ToolbarButton title={state.onLink ? 'Ubah tautan' : 'Tautkan teks'} disabled={disabled} active={state.onLink} onClick={onEditLink}>
          <Link2 className="h-3.5 w-3.5" />
        </ToolbarButton>
      )}

      {state.inTable && (
        <>
          <ToolbarSeparator />
          {features.table ? (
            <TableMenu editor={editor} disabled={disabled} />
          ) : (
            // Fitur tabel dimatikan admin: tabel lama tetap boleh dihapus, tapi tidak diubah.
            <ToolbarButton title="Hapus tabel" disabled={disabled} onClick={() => editor.chain().focus().deleteTable().run()}>
              <Trash2 className="h-3.5 w-3.5" />
            </ToolbarButton>
          )}
        </>
      )}

      {state.onImage && (
        <>
          <ToolbarSeparator />
          {features.image && (
            <ToolbarButton title="Ubah teks alternatif" disabled={disabled} onClick={onEditAlt}>
              Alt
            </ToolbarButton>
          )}
          <ToolbarButton title="Hapus gambar" disabled={disabled} onClick={() => editor.chain().focus().deleteSelection().run()}>
            <Trash2 className="h-3.5 w-3.5" />
          </ToolbarButton>
        </>
      )}

      {state.onLink && (
        <ToolbarButton title="Lepas tautan" disabled={disabled} onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}>
          <Unlink className="h-3.5 w-3.5" />
        </ToolbarButton>
      )}
    </>
  );
}

/** Code block + pilihan bahasa. Pewarnaan di editor dari CodeBlockLowlight, tidak ikut tersimpan. */
function CodeBlockControls({ editor, disabled }: { editor: Editor; disabled: boolean }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      inCodeBlock: current.isActive('codeBlock'),
      language: (current.getAttributes('codeBlock').language as string | null | undefined) ?? null,
    }),
  });
  return (
    <>
      <ToolbarButton
        title={state.inCodeBlock ? 'Lepas code block' : 'Code block'}
        disabled={disabled}
        active={state.inCodeBlock}
        onClick={() => editor.chain().focus().toggleCodeBlock({ language: DEFAULT_CODE_LANGUAGE }).run()}
      >
        <SquareCode className="h-3.5 w-3.5" />
      </ToolbarButton>
      {state.inCodeBlock && (
        <select
          aria-label="Bahasa code block"
          title="Bahasa code block"
          disabled={disabled}
          value={state.language ?? DEFAULT_CODE_LANGUAGE}
          onMouseDown={(event) => event.stopPropagation()}
          onChange={(event) => editor.chain().focus().updateAttributes('codeBlock', { language: event.target.value }).run()}
          className="h-7 rounded-md border bg-background px-1.5 text-xs text-muted-foreground disabled:opacity-40"
        >
          {CODE_LANGUAGES.map((language) => (
            <option key={language.value} value={language.value}>
              {language.label}
            </option>
          ))}
        </select>
      )}
    </>
  );
}

function ToolbarButtons({ editor, disabled }: { editor: Editor; disabled: boolean }) {
  return (
    <>
      <ToolbarButton title="Bold" disabled={disabled} active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}>
        <span className="font-bold">B</span>
      </ToolbarButton>
      <ToolbarButton title="Italic" disabled={disabled} active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}>
        <span className="italic">I</span>
      </ToolbarButton>
      <ToolbarButton title="Underline" disabled={disabled} active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}>
        <span className="underline underline-offset-2">U</span>
      </ToolbarButton>
      <ToolbarButton title="Strikethrough" disabled={disabled} active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}>
        S
      </ToolbarButton>

      <ToolbarSeparator />

      <ToolbarButton
        title="Heading 1"
        disabled={disabled}
        active={editor.isActive('heading', { level: 1 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
      >
        H1
      </ToolbarButton>
      <ToolbarButton
        title="Heading 2"
        disabled={disabled}
        active={editor.isActive('heading', { level: 2 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        H2
      </ToolbarButton>
      <ToolbarButton
        title="Heading 3"
        disabled={disabled}
        active={editor.isActive('heading', { level: 3 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
      >
        H3
      </ToolbarButton>

      <ToolbarSeparator />

      <ToolbarButton
        title="Align left"
        disabled={disabled}
        active={editor.isActive({ textAlign: 'left' })}
        onClick={() => editor.chain().focus().setTextAlign('left').run()}
      >
        <span className="text-left">≡</span>
      </ToolbarButton>
      <ToolbarButton
        title="Align center"
        disabled={disabled}
        active={editor.isActive({ textAlign: 'center' })}
        onClick={() => editor.chain().focus().setTextAlign('center').run()}
      >
        <span className="text-center">≡</span>
      </ToolbarButton>
      <ToolbarButton
        title="Align right"
        disabled={disabled}
        active={editor.isActive({ textAlign: 'right' })}
        onClick={() => editor.chain().focus().setTextAlign('right').run()}
      >
        <span className="text-right">≡</span>
      </ToolbarButton>
      <ToolbarButton
        title="Justify"
        disabled={disabled}
        active={editor.isActive({ textAlign: 'justify' })}
        onClick={() => editor.chain().focus().setTextAlign('justify').run()}
      >
        <span className="text-justify">≡</span>
      </ToolbarButton>

      <ToolbarSeparator />

      <ToolbarButton
        title="Bullet list"
        disabled={disabled}
        active={editor.isActive('bulletList')}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        •
      </ToolbarButton>
      <ToolbarButton
        title="Numbered list"
        disabled={disabled}
        active={editor.isActive('orderedList')}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        1.
      </ToolbarButton>

      <ToolbarButton
        title="Quote"
        disabled={disabled}
        active={editor.isActive('blockquote')}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        “ ”
      </ToolbarButton>
      <ToolbarButton
        title="Code"
        disabled={disabled}
        active={editor.isActive('code')}
        onClick={() => editor.chain().focus().toggleCode().run()}
      >
        {'</>'}
      </ToolbarButton>
      <CodeBlockControls editor={editor} disabled={disabled} />

      <ToolbarSeparator />

      <ToolbarButton title="Horizontal rule" disabled={disabled} onClick={() => editor.chain().focus().setHorizontalRule().run()}>
        ―
      </ToolbarButton>
      <ToolbarButton title="Clear formatting" disabled={disabled} onClick={() => editor.chain().focus().clearNodes().unsetAllMarks().run()}>
        Tx
      </ToolbarButton>

      <ToolbarSeparator />

      <ToolbarButton title="Undo" disabled={disabled} onClick={() => editor.chain().focus().undo().run()}>
        ↶
      </ToolbarButton>
      <ToolbarButton title="Redo" disabled={disabled} onClick={() => editor.chain().focus().redo().run()}>
        ↷
      </ToolbarButton>
    </>
  );
}

export function RichTextEditor({
  value,
  onChange,
  disabled = false,
  placeholder,
  className,
  features = NO_FEATURES,
  template = [],
  onUploadAttachment,
  blockApi,
  onUploadVideo,
}: RichTextEditorProps) {
  const [wordCount, setWordCount] = useState(() => countWords(value));
  const [characterCount, setCharacterCount] = useState(() => value.replace(/<[^>]*>/g, '').length);
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [altDialogOpen, setAltDialogOpen] = useState(false);
  const [lockedPresent, setLockedPresent] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [blocks, setBlocks] = useState<Map<string, StudioInteractiveBlock>>(new Map());
  const [blockDraft, setBlockDraft] = useState<(BlockDraft & { id?: string }) | null>(null);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [youtubeDialogOpen, setYoutubeDialogOpen] = useState(false);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);

  const {
    image: imageOn,
    table: tableOn,
    link: linkOn,
    structure: structureOn,
    attachment: attachmentOn,
    interactive: interactiveOn,
    video: videoOn,
  } = features;
  // Node dari fitur yang OFF tetap di-parse (supaya isi lama tidak hilang) tapi dikunci.
  const lockedNodeTypes = useMemo(
    () => [
      ...(imageOn ? [] : ['image']),
      ...(tableOn ? [] : ['table']),
      ...(structureOn ? [] : ['callout']),
      ...(attachmentOn ? [] : ['attachment']),
      ...(interactiveOn ? [] : ['interactiveBlock']),
      ...(videoOn ? [] : ['chapterVideo', 'youtubeEmbed']),
    ],
    [imageOn, tableOn, structureOn, attachmentOn, interactiveOn, videoOn],
  );

  useEffect(() => {
    if (!blockApi) return;
    let cancelled = false;
    void blockApi
      .list()
      .then((list) => {
        if (!cancelled) setBlocks(new Map(list.map((block) => [block.id, block])));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [blockApi]);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
          // Diganti CodeBlockLowlight (pewarnaan sintaks + pilihan bahasa).
          codeBlock: false,
          link: {
            openOnClick: false,
            autolink: linkOn,
            linkOnPaste: linkOn,
            defaultProtocol: 'https',
            protocols: ['https', 'http', 'mailto'],
            HTMLAttributes: { target: '_blank', rel: 'noopener nofollow ugc' },
          },
        }),
        TextAlign.configure({ types: ['heading', 'paragraph'] }),
        Underline,
        CodeBlockLowlight.configure({ lowlight, defaultLanguage: DEFAULT_CODE_LANGUAGE }),
        Placeholder.configure({ placeholder: placeholder ?? 'Mulai menulis chapter di sini…' }),
        Image.configure({ inline: false, allowBase64: false }),
        TableKit.configure({ table: { resizable: false } }),
        Callout,
        Attachment,
        InteractiveBlockNode,
        ChapterVideoNode,
        YoutubeEmbedNode,
        LockedContent.configure({ lockedNodeTypes }),
      ],
      content: value || '',
      editable: !disabled,
      immediatelyRender: false,
      onCreate: ({ editor: created }) => setLockedPresent(hasLockedNodes(created.state.doc, lockedNodeTypes)),
      onUpdate: ({ editor: updated }) => {
        const text = updated.getText();
        setWordCount(countWords(text));
        setCharacterCount(text.length);
        setLockedPresent(hasLockedNodes(updated.state.doc, lockedNodeTypes));
        onChange(updated.getHTML());
      },
      editorProps: {
        attributes: { class: EDITOR_CONTENT_CLASS },
        transformPastedHTML: (html) =>
          stripDisabledPastedHtml(html, { image: imageOn, table: tableOn, link: linkOn, structure: structureOn }),
      },
    },
    [imageOn, tableOn, linkOn, structureOn, attachmentOn, interactiveOn, videoOn],
  );

  async function handleVideoPicked(file: File) {
    if (!editor || !onUploadVideo) return;
    setVideoProgress(0);
    try {
      const uploaded = await onUploadVideo(file, setVideoProgress);
      editor.chain().focus().insertChapterVideo({ id: uploaded.id, fileName: uploaded.fileName, poster: uploaded.posterUrl }).run();
      toast.success('Video ditambahkan.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Gagal mengunggah video.');
    } finally {
      setVideoProgress(null);
    }
  }

  async function handleSaveBlock(draft: BlockDraft & { id?: string }) {
    if (!editor || !blockApi) return;
    if (draft.id) {
      const updated = await blockApi.update(draft.id, draft);
      setBlocks((current) => new Map(current).set(updated.id, updated));
      editor.chain().focus().updateAttributes('interactiveBlock', { title: updated.title }).run();
      toast.success('Blok diperbarui.');
      return;
    }
    const created = await blockApi.create(draft);
    setBlocks((current) => new Map(current).set(created.id, created));
    editor.chain().focus().insertInteractiveBlock({ id: created.id, type: created.type, title: created.title }).run();
  }

  function configureSelectedBlock() {
    if (!editor) return;
    const id = String(editor.getAttributes('interactiveBlock').id ?? '');
    const block = blocks.get(id);
    if (!block) {
      toast.error('Data blok belum termuat. Coba lagi sebentar.');
      return;
    }
    setBlockDraft({ id: block.id, type: block.type, title: block.title, config: block.config, artifactKey: block.artifactKey });
  }

  async function handleAttachmentPicked(file: File) {
    if (!editor || !onUploadAttachment) return;
    setUploadingAttachment(true);
    try {
      const uploaded = await onUploadAttachment(file);
      editor.chain().focus().insertAttachment({ id: uploaded.id, fileName: uploaded.fileName, fileSize: uploaded.sizeBytes }).run();
      toast.success('Lampiran ditambahkan.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Gagal mengunggah lampiran.');
    } finally {
      setUploadingAttachment(false);
    }
  }

  useEffect(() => {
    if (!editor || editor.isEditable === !disabled) return;
    // `emitUpdate: false` WAJIB — default TipTap memicu event `update`, yang lewat `onUpdate`
    // menimpa `value` dengan isi editor saat itu (bisa masih kosong bila editor dibuat sebelum
    // konten Chapter termuat), sehingga isi Chapter bisa terhapus saat disimpan.
    editor.setEditable(!disabled, false);
  }, [editor, disabled]);

  // Sync balik value->editor (mis. saat pindah chapter lain lewat sidebar)
  // TANPA emit onUpdate lagi, supaya tidak muter (loop) dgn onChange di atas.
  useEffect(() => {
    if (!editor) return;
    if (value !== editor.getHTML()) {
      editor.commands.setContent(value || '', { emitUpdate: false });
    }
    const text = editor.getText();
    setWordCount(countWords(text));
    setCharacterCount(text.length);
    setLockedPresent(hasLockedNodes(editor.state.doc, lockedNodeTypes));
  }, [value, editor, lockedNodeTypes]);

  const currentLinkHref = editor?.isActive('link') ? String(editor.getAttributes('link').href ?? '') : '';
  const currentImageAlt = editor?.isActive('image') ? String(editor.getAttributes('image').alt ?? '') : '';

  return (
    <div className={cn('flex h-full flex-col overflow-hidden rounded-lg border bg-card', className)}>
      <div className="flex flex-wrap items-center gap-1 border-b bg-muted/40 px-2 py-1.5">
        {editor && <ToolbarButtons editor={editor} disabled={disabled} />}
        {editor && (
          <MediaToolbarButtons
            editor={editor}
            disabled={disabled}
            features={features}
            onPickImage={() => fileInputRef.current?.click()}
            onEditLink={() => {
              if (editor.state.selection.empty && !editor.isActive('link')) {
                toast.info('Pilih teks yang ingin ditautkan terlebih dahulu.');
                return;
              }
              setLinkDialogOpen(true);
            }}
            onEditAlt={() => setAltDialogOpen(true)}
            onInsertTemplate={
              template.length > 0 ? () => editor.chain().focus().insertContent(templateToHtml(template)).run() : undefined
            }
            onPickAttachment={onUploadAttachment ? () => attachmentInputRef.current?.click() : undefined}
            uploadingAttachment={uploadingAttachment}
            onAddBlock={blockApi ? (type) => setBlockDraft({ type, title: '', config: {} as BlockDraft['config'] }) : undefined}
            onConfigureBlock={blockApi ? configureSelectedBlock : undefined}
            onPickVideo={onUploadVideo ? () => videoInputRef.current?.click() : undefined}
            videoProgress={videoProgress}
            onAddYoutube={() => setYoutubeDialogOpen(true)}
          />
        )}
      </div>
      {lockedPresent && (
        <div className="flex items-start gap-2 border-b bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <p>
            Chapter ini memuat elemen (gambar, tabel, kotak berlabel, lampiran, blok interaktif, atau video) dari fitur yang sudah dinonaktifkan admin Platform. Elemen bergaris putus-putus tetap tampil untuk pembaca, tetapi
            hanya bisa dihapus.
          </p>
        </div>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0] ?? null;
          event.target.value = '';
          setPendingImage(picked);
        }}
      />
      <input
        ref={attachmentInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt"
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = '';
          if (picked) void handleAttachmentPicked(picked);
        }}
      />
      <InteractiveBlockDialog
        draft={blockDraft}
        onClose={() => setBlockDraft(null)}
        onSave={handleSaveBlock}
        loadArtifactKeys={blockApi?.artifactKeys}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/mp4,video/webm"
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = '';
          if (picked) void handleVideoPicked(picked);
        }}
      />
      <TextPromptDialog
        open={youtubeDialogOpen}
        title="Sematkan video YouTube"
        description="Tempel tautan video YouTube. Diputar lewat youtube-nocookie.com."
        label="Tautan YouTube"
        initialValue=""
        placeholder="https://www.youtube.com/watch?v=…"
        submitLabel="Sematkan"
        validate={(value) => (parseYoutubeId(value) ? null : 'Tautan YouTube tidak dikenali.')}
        onClose={() => setYoutubeDialogOpen(false)}
        onSubmit={(value) => {
          const id = parseYoutubeId(value);
          if (id) editor?.chain().focus().insertYoutube(id).run();
        }}
      />
      <ImageInsertDialog
        file={pendingImage}
        onClose={() => setPendingImage(null)}
        onInsert={({ src, alt }) => editor?.chain().focus().setImage({ src, alt }).run()}
      />
      <TextPromptDialog
        open={linkDialogOpen}
        title={currentLinkHref ? 'Ubah tautan' : 'Tautkan teks'}
        description="Tautan dibuka di tab baru untuk pembaca."
        label="Alamat"
        initialValue={currentLinkHref}
        placeholder="https://contoh.com"
        submitLabel="Simpan"
        validate={validateLinkHref}
        onClose={() => setLinkDialogOpen(false)}
        onSubmit={(href) => editor?.chain().focus().extendMarkRange('link').setLink({ href }).run()}
      />
      <TextPromptDialog
        open={altDialogOpen}
        title="Teks alternatif gambar"
        description="Dibacakan pembaca layar dan tampil bila gambar gagal dimuat."
        label="Teks alternatif"
        initialValue={currentImageAlt}
        submitLabel="Simpan"
        onClose={() => setAltDialogOpen(false)}
        onSubmit={(alt) => editor?.chain().focus().updateAttributes('image', { alt }).run()}
      />
      <div className="flex-1 overflow-y-auto">
        <EditorContent editor={editor} />
      </div>
      <div className="flex shrink-0 items-center justify-end gap-3 border-t bg-muted/20 px-3 py-1.5 text-xs text-muted-foreground">
        <span>{wordCount.toLocaleString('id-ID')} kata</span>
        <span>{characterCount.toLocaleString('id-ID')} karakter</span>
      </div>
    </div>
  );
}
