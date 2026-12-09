import { mergeAttributes, Node } from '@tiptap/core';

/**
 * Node Tiptap konten edukasi fase 2 (plan/bookpedia/educational-content-plan.md §5.3, §6.3).
 * HTML-nya harus cocok dengan whitelist sanitizer bookpedia-api
 * (`src/common/chapter-content/chapter-content-sanitizer.ts`).
 */

export const CALLOUT_KINDS = ['fact', 'data', 'experience', 'assumption', 'opinion', 'simulation', 'warning'] as const;
export type CalloutKind = (typeof CALLOUT_KINDS)[number];

/** Label callout — dipakai toolbar; label tampilan ada di CSS (`aside[data-callout]::before`). */
export const CALLOUT_LABEL: Record<CalloutKind, string> = {
  fact: 'Fakta',
  data: 'Data/Riset',
  experience: 'Pengalaman lapangan',
  assumption: 'Asumsi',
  opinion: 'Opini penulis',
  simulation: 'Simulasi',
  warning: 'Peringatan',
};

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    callout: {
      setCallout: (kind: CalloutKind) => ReturnType;
      unsetCallout: () => ReturnType;
    };
    attachment: {
      insertAttachment: (attrs: { id: string; fileName: string; fileSize: number }) => ReturnType;
    };
    interactiveBlock: {
      insertInteractiveBlock: (attrs: { id: string; type: string; title: string }) => ReturnType;
    };
    chapterVideo: {
      insertChapterVideo: (attrs: { id: string; fileName: string; poster: string | null }) => ReturnType;
    };
    youtubeEmbed: {
      insertYoutube: (youtubeId: string) => ReturnType;
    };
  }
}

/** Kotak berlabel `<aside data-callout="fact">…</aside>`. */
export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      kind: {
        default: 'fact',
        parseHTML: (element) => element.getAttribute('data-callout') ?? 'fact',
        renderHTML: (attributes) => ({ 'data-callout': attributes.kind as string }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'aside[data-callout]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['aside', mergeAttributes(HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setCallout:
        (kind) =>
        ({ commands, editor }) =>
          editor.isActive('callout') ? commands.updateAttributes('callout', { kind }) : commands.wrapIn(this.name, { kind }),
      unsetCallout:
        () =>
        ({ commands }) =>
          commands.lift(this.name),
    };
  },
});

/** Penanda lampiran `<div data-attachment-id data-file-name data-file-size></div>` (atom). */
export const Attachment = Node.create({
  name: 'attachment',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-attachment-id'),
        renderHTML: (attributes) => ({ 'data-attachment-id': attributes.id as string }),
      },
      fileName: {
        default: 'Lampiran',
        parseHTML: (element) => element.getAttribute('data-file-name') ?? 'Lampiran',
        renderHTML: (attributes) => ({ 'data-file-name': attributes.fileName as string }),
      },
      fileSize: {
        default: 0,
        parseHTML: (element) => Number(element.getAttribute('data-file-size') ?? 0),
        renderHTML: (attributes) => ({ 'data-file-size': String(attributes.fileSize ?? 0) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-attachment-id]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes)];
  },

  addCommands() {
    return {
      insertAttachment:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
    };
  },
});

/**
 * Penanda blok interaktif `<div data-block-id data-block-type data-block-title></div>`
 * (fase 3). Konfigurasi blok disimpan di API (`chapter_interactive_block`),
 * HTML hanya memegang id; judul di atribut hanya untuk tampilan editor.
 */
export const InteractiveBlockNode = Node.create({
  name: 'interactiveBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-block-id'),
        renderHTML: (attributes) => ({ 'data-block-id': attributes.id as string }),
      },
      type: {
        default: 'text',
        parseHTML: (element) => element.getAttribute('data-block-type') ?? 'text',
        renderHTML: (attributes) => ({ 'data-block-type': attributes.type as string }),
      },
      title: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-block-title') ?? '',
        renderHTML: (attributes) => ({ 'data-block-title': attributes.title as string }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-block-id]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes)];
  },

  addCommands() {
    return {
      insertInteractiveBlock:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
    };
  },
});

/** Video unggahan (fase 4) `<div data-video-id data-file-name data-poster>` — diputar reader lewat URL sementara. */
export const ChapterVideoNode = Node.create({
  name: 'chapterVideo',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-video-id'),
        renderHTML: (attributes) => ({ 'data-video-id': attributes.id as string }),
      },
      fileName: {
        default: 'Video',
        parseHTML: (element) => element.getAttribute('data-file-name') ?? 'Video',
        renderHTML: (attributes) => ({ 'data-file-name': attributes.fileName as string }),
      },
      poster: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-poster'),
        renderHTML: (attributes) => (attributes.poster ? { 'data-poster': attributes.poster as string } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-video-id]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes)];
  },

  addCommands() {
    return {
      insertChapterVideo:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
    };
  },
});

/** Embed YouTube (fase 4) `<div data-youtube-id>` — reader merender iframe youtube-nocookie. */
export const YoutubeEmbedNode = Node.create({
  name: 'youtubeEmbed',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      youtubeId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-youtube-id'),
        renderHTML: (attributes) => ({ 'data-youtube-id': attributes.youtubeId as string }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-youtube-id]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes)];
  },

  addCommands() {
    return {
      insertYoutube:
        (youtubeId) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { youtubeId } }),
    };
  },
});

/** Ambil id video dari URL YouTube (watch, youtu.be, shorts, embed) atau id langsung. */
export function parseYoutubeId(input: string): string | null {
  const value = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\.|^m\./, '');
    if (host === 'youtu.be') return /^[A-Za-z0-9_-]{11}$/.test(url.pathname.slice(1)) ? url.pathname.slice(1) : null;
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const fromQuery = url.searchParams.get('v');
      if (fromQuery && /^[A-Za-z0-9_-]{11}$/.test(fromQuery)) return fromQuery;
      const match = /^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/.exec(url.pathname);
      return match ? match[1] : null;
    }
  } catch {
    return null;
  }
  return null;
}
