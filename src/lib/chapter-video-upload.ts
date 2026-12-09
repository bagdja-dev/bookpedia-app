'use client';

import { apiClient } from '@/lib/api-client';
import { uploadImage } from '@/lib/upload-image';

/**
 * Unggah video Chapter (konten edukasi fase 4, plan §5.2, E-D2):
 * 1. ambil frame sebagai poster di browser (canvas) → unggah sebagai gambar biasa;
 * 2. minta presigned PUT URL (video PRIVAT) dari bookpedia-api;
 * 3. PUT isi file LANGSUNG ke bucket (tidak lewat VPS) dengan progres;
 * 4. konfirmasi ke API.
 * Butuh CORS bucket privat mengizinkan PUT dari origin app.
 */
export const MAX_CHAPTER_VIDEO_BYTES = 200 * 1024 * 1024;
const VIDEO_TYPES = ['video/mp4', 'video/webm'];

async function capturePoster(file: File): Promise<File | null> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error('Video tidak bisa dibaca browser.'));
    });
    video.currentTime = Math.min(1, (video.duration || 2) / 2);
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
    });
    const width = Math.min(1280, video.videoWidth || 1280);
    const height = Math.round(width * ((video.videoHeight || 720) / (video.videoWidth || 1280)));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')?.drawImage(video, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.8));
    return blob ? new File([blob], `${file.name.replace(/\.[^.]+$/, '')}-poster.webp`, { type: 'image/webp' }) : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function putWithProgress(url: string, headers: Record<string, string>, file: File, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    Object.entries(headers).forEach(([name, value]) => xhr.setRequestHeader(name, value));
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Unggahan video gagal (HTTP ${xhr.status}).`)));
    xhr.onerror = () => reject(new Error('Unggahan video terputus. Periksa koneksi lalu coba lagi.'));
    xhr.send(file);
  });
}

export async function uploadChapterVideo(
  bookId: string,
  chapterId: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<{ id: string; fileName: string; posterUrl: string | null }> {
  if (!VIDEO_TYPES.includes(file.type)) throw new Error('Format video harus MP4 (H.264) atau WebM.');
  if (file.size > MAX_CHAPTER_VIDEO_BYTES) throw new Error('Ukuran video maksimal 200MB. Kompres ke 720p sebelum diunggah.');

  const posterFile = await capturePoster(file);
  const posterUrl = posterFile ? await uploadImage(posterFile, 'chapters').then((result) => result.url).catch(() => null) : null;

  const base = `/books/${bookId}/chapters/${chapterId}/videos`;
  const upload = await apiClient<{ videoId: string; uploadUrl: string; headers: Record<string, string> }>(`${base}/upload-url`, {
    method: 'POST',
    body: JSON.stringify({ fileName: file.name, mimeType: file.type, sizeBytes: file.size }),
  });
  await putWithProgress(upload.uploadUrl, upload.headers, file, onProgress);
  const confirmed = await apiClient<{ id: string; fileName: string; posterUrl: string | null }>(`${base}/${upload.videoId}/confirm`, {
    method: 'POST',
    body: JSON.stringify(posterUrl ? { posterUrl } : {}),
  });
  onProgress(100);
  return { id: confirmed.id, fileName: confirmed.fileName, posterUrl: confirmed.posterUrl };
}
