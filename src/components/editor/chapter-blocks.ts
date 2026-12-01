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
