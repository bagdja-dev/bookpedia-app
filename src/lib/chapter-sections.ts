/**
 * Navigasi bagian Chapter (konten edukasi fase 2,
 * plan/bookpedia/educational-content-plan.md §6.2). Setiap heading H2 di isi
 * Chapter menjadi satu bagian. Dipakai server (daftar bagian) dan client
 * (memberi `id` saat render) — urutannya harus sama.
 */
const H2_PATTERN = /<h2\b([^>]*)>([\s\S]*?)<\/h2>/gi;

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

export function sectionAnchorId(index: number): string {
  return `bagian-${index + 1}`;
}

export function extractChapterSections(html: string): Array<{ id: string; title: string }> {
  const sections: Array<{ id: string; title: string }> = [];
  for (const match of html.matchAll(H2_PATTERN)) {
    const title = decodeEntities(match[2].replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
    sections.push({ id: sectionAnchorId(sections.length), title: title || `Bagian ${sections.length + 1}` });
  }
  return sections;
}

/** Tambah `id="bagian-N"` ke setiap H2 — tidak mengubah textContent (offset highlight aman). */
export function withSectionAnchors(html: string): string {
  let index = 0;
  return html.replace(/<h2\b(?![^>]*\bid=)/gi, () => `<h2 id="${sectionAnchorId(index++)}"`);
}
