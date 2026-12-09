import { common, createLowlight } from 'lowlight';

/**
 * Pewarnaan sintaks code block Chapter.
 *
 * Isi Chapter disimpan TANPA pewarnaan: `<pre><code class="language-xxx">teks</code></pre>`.
 * Editor mewarnai lewat CodeBlockLowlight (dekorasi ProseMirror, tidak ikut tersimpan),
 * reader mewarnai saat render lewat `highlightCodeBlocks`. Pewarnaan hanya membungkus
 * teks dengan `<span class="hljs-…">` — `textContent` tidak berubah, jadi offset
 * highlight pembaca tetap aman.
 */
export const lowlight = createLowlight(common);

/** Bahasa yang bisa dipilih penulis. `value` = nama bahasa lowlight (harus ada di `common`). */
export const CODE_LANGUAGES = [
  { value: 'plaintext', label: 'Teks biasa' },
  { value: 'bash', label: 'Bash / Shell' },
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'csharp', label: 'C#' },
  { value: 'css', label: 'CSS' },
  { value: 'go', label: 'Go' },
  { value: 'graphql', label: 'GraphQL' },
  { value: 'xml', label: 'HTML / XML' },
  { value: 'java', label: 'Java' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'json', label: 'JSON' },
  { value: 'kotlin', label: 'Kotlin' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'php', label: 'PHP' },
  { value: 'python', label: 'Python' },
  { value: 'r', label: 'R' },
  { value: 'ruby', label: 'Ruby' },
  { value: 'rust', label: 'Rust' },
  { value: 'scss', label: 'SCSS' },
  { value: 'sql', label: 'SQL' },
  { value: 'swift', label: 'Swift' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'vbnet', label: 'VB.NET' },
  { value: 'yaml', label: 'YAML' },
] as const;

export const DEFAULT_CODE_LANGUAGE = 'plaintext';

interface HastText {
  type: 'text';
  value: string;
}

interface HastElement {
  type: 'element';
  properties?: { className?: unknown };
  children: HastNode[];
}

type HastNode = HastText | HastElement | { type: string };

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function decodeHtml(html: string): string {
  return html
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

/** Ubah pohon hast lowlight ke HTML. Hanya `span` dengan kelas `hljs-*` yang dihasilkan. */
function hastToHtml(nodes: HastNode[]): string {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'text') {
      out += escapeHtml((node as HastText).value);
    } else if (node.type === 'element') {
      const element = node as HastElement;
      const classes = Array.isArray(element.properties?.className)
        ? element.properties.className.filter((name): name is string => typeof name === 'string' && /^hljs-[\w-]+$/.test(name))
        : [];
      const inner = hastToHtml(element.children);
      out += classes.length > 0 ? `<span class="${classes.join(' ')}">${inner}</span>` : inner;
    }
  }
  return out;
}

const CODE_BLOCK_PATTERN = /<pre>\s*<code class="language-([a-z0-9+#-]{1,30})">([^<]*)<\/code>\s*<\/pre>/gi;

/**
 * Warnai code block ber-bahasa di HTML Chapter. Code block tanpa bahasa, bahasa yang
 * tidak dikenal, atau yang isinya sudah mengandung tag dibiarkan apa adanya.
 */
export function highlightCodeBlocks(html: string): string {
  if (!html.includes('<pre')) return html;
  return html.replace(CODE_BLOCK_PATTERN, (match, language: string, escaped: string) => {
    const name = language.toLowerCase();
    if (name === DEFAULT_CODE_LANGUAGE || !lowlight.registered(name)) return match;
    try {
      const tree = lowlight.highlight(name, decodeHtml(escaped));
      return `<pre><code class="language-${name} hljs">${hastToHtml(tree.children as HastNode[])}</code></pre>`;
    } catch {
      return match;
    }
  });
}
