import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

/**
 * Fitur Konten Chapter yang dimatikan admin setelah terlanjur dipakai
 * (plan/bookpedia/educational-content-plan.md E-D3): elemen lama tetap ada,
 * tetapi di editor HANYA bisa dihapus utuh — tidak bisa diubah, ditambah,
 * atau ditempel baru.
 *
 * - `filterTransaction` menolak perubahan yang menyentuh BAGIAN DALAM node
 *   terkunci. Mengganti/menghapus node itu utuh (rentang mencakup seluruh
 *   node) tetap boleh, begitu juga undo.
 * - Dekorasi `chapter-locked-node` menandai node terkunci (lihat globals.css).
 * - Penyaringan HTML tempelan dilakukan terpisah lewat `stripDisabledPastedHtml`.
 *
 * API tetap menegakkan aturan yang sama saat menyimpan (sanitizer chapter);
 * ini hanya supaya penulis tidak kehilangan editan secara diam-diam.
 */

export interface LockedContentOptions {
  /** Nama node ProseMirror yang dikunci, mis. ['image', 'table']. */
  lockedNodeTypes: string[];
}

const lockedContentKey = new PluginKey('chapterLockedContent');
const LOCKED_TITLE = 'Fitur ini dinonaktifkan admin Platform — hanya bisa dihapus.';

function collectLockedRanges(doc: ProseMirrorNode, types: Set<string>): Array<{ from: number; to: number }> {
  const ranges: Array<{ from: number; to: number }> = [];
  doc.descendants((node, pos) => {
    if (types.has(node.type.name)) {
      ranges.push({ from: pos, to: pos + node.nodeSize });
      return false;
    }
    return true;
  });
  return ranges;
}

function touchesLockedInterior(tr: Transaction, types: Set<string>): boolean {
  for (let index = 0; index < tr.steps.length; index += 1) {
    const doc = tr.docs[index];
    const locked = collectLockedRanges(doc, types);
    if (locked.length === 0) continue;

    let violated = false;
    tr.steps[index].getMap().forEach((oldStart, oldEnd) => {
      for (const range of locked) {
        const coversWhole = oldStart <= range.from && oldEnd >= range.to;
        const intersectsInterior = oldStart < range.to && oldEnd > range.from;
        const insertsInside = oldStart === oldEnd && oldStart > range.from && oldStart < range.to;
        if ((intersectsInterior || insertsInside) && !coversWhole) violated = true;
      }
    });
    // AttrStep/MarkStep pada node terkunci tidak punya rentang di StepMap —
    // cek posisinya langsung.
    const step = tr.steps[index].toJSON() as { stepType?: string; pos?: number; from?: number; to?: number };
    if (!violated && (step.stepType === 'attr' || step.stepType === 'addMark' || step.stepType === 'removeMark' || step.stepType === 'addNodeMark' || step.stepType === 'removeNodeMark')) {
      const from = step.pos ?? step.from ?? 0;
      const to = step.to ?? from + 1;
      violated = locked.some((range) => from < range.to && to > range.from);
    }
    if (violated) return true;
  }
  return false;
}

export const LockedContent = Extension.create<LockedContentOptions>({
  name: 'chapterLockedContent',

  addOptions() {
    return { lockedNodeTypes: [] };
  },

  addProseMirrorPlugins() {
    const types = new Set(this.options.lockedNodeTypes);
    if (types.size === 0) return [];

    return [
      new Plugin({
        key: lockedContentKey,
        filterTransaction: (tr) => !tr.docChanged || !touchesLockedInterior(tr, types),
        props: {
          decorations: (state) =>
            DecorationSet.create(
              state.doc,
              collectLockedRanges(state.doc, types).map((range) =>
                Decoration.node(range.from, range.to, { class: 'chapter-locked-node', title: LOCKED_TITLE }),
              ),
            ),
        },
      }),
    ];
  },
});

/** Apakah dokumen memuat node terkunci — untuk banner peringatan di atas editor. */
export function hasLockedNodes(doc: ProseMirrorNode, lockedNodeTypes: string[]): boolean {
  if (lockedNodeTypes.length === 0) return false;
  return collectLockedRanges(doc, new Set(lockedNodeTypes)).length > 0;
}

/**
 * Buang elemen dari fitur yang nonaktif dari HTML tempelan (tabel/gambar
 * dibuang, tautan & kotak berlabel dilepas). Penanda lampiran & blok interaktif
 * SELALU dibuang — keduanya hanya sah untuk Chapter tempat ia dibuat.
 */
export function stripDisabledPastedHtml(
  html: string,
  features: { image: boolean; table: boolean; link: boolean; structure: boolean },
): string {
  if (typeof window === 'undefined') return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  const root = template.content;
  root.querySelectorAll('div[data-attachment-id], div[data-block-id], div[data-video-id]').forEach((element) => element.remove());
  if (!features.structure) {
    root.querySelectorAll('aside[data-callout]').forEach((element) => {
      element.replaceWith(...Array.from(element.childNodes));
    });
  }
  if (!features.image) root.querySelectorAll('img').forEach((element) => element.remove());
  if (!features.table) root.querySelectorAll('table').forEach((element) => element.remove());
  if (!features.link) {
    root.querySelectorAll('a').forEach((element) => {
      element.replaceWith(...Array.from(element.childNodes));
    });
  }
  return template.innerHTML;
}
