/**
 * Ganti penanda video di isi Chapter dengan pemutar (konten edukasi fase 4).
 * Elemen yang disisipkan TIDAK berisi teks (label lewat CSS ::before) supaya
 * offset highlight (textContent) tidak bergeser.
 */
export type ChapterVideoPlayback = Record<string, { url: string; posterUrl: string | null }>;

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const VIDEO_MARKER = /<div data-video-id="([0-9a-f-]{36})"[^>]*><\/div>/gi;
const YOUTUBE_MARKER = /<div data-youtube-id="([A-Za-z0-9_-]{11})"[^>]*><\/div>/g;

export function withChapterMedia(html: string, videos: ChapterVideoPlayback | undefined): string {
  return html
    .replace(VIDEO_MARKER, (_, id: string) => {
      const video = videos?.[id] ?? videos?.[id.toLowerCase()];
      if (!video) return `<div class="chapter-media-unavailable" data-video-id="${id}"></div>`;
      const poster = video.posterUrl ? ` poster="${escapeAttribute(video.posterUrl)}"` : '';
      return (
        `<div class="chapter-media" data-video-id="${id}">` +
        `<video controls playsinline preload="metadata" controlslist="nodownload" src="${escapeAttribute(video.url)}"${poster}></video>` +
        `</div>`
      );
    })
    .replace(
      YOUTUBE_MARKER,
      (_, id: string) =>
        `<div class="chapter-media" data-youtube-id="${id}">` +
        `<iframe src="https://www.youtube-nocookie.com/embed/${id}" title="Video YouTube" loading="lazy" ` +
        `allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen ` +
        `referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`,
    );
}
