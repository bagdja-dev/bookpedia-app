/**
 * Route BFF upload lampiran Chapter (konten edukasi fase 2,
 * plan/bookpedia/educational-content-plan.md §5.3). Terpisah dari
 * `app/api/proxy` karena proxy membaca body sebagai teks (merusak
 * multipart) — pola sama `app/api/uploads/image/route.ts`, ditambah header
 * Platform karena endpoint Chapter di-scope per Platform (fail-closed).
 */
import { NextRequest, NextResponse } from 'next/server';

import { PLATFORM_SLUG_HEADER } from '@/lib/platform-slug-header';
import { resolvePlatformSlugFromHost } from '@/lib/platform-resolve';
import { getSession } from '@/lib/session';

const API_BASE = process.env.NEXT_PUBLIC_BOOKPEDIA_API_URL ?? 'http://localhost:5020';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const { token } = await getSession();
  if (!token) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  let incoming: FormData;
  try {
    incoming = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid form data' }, { status: 400 });
  }

  const bookId = incoming.get('bookId');
  const chapterId = incoming.get('chapterId');
  const file = incoming.get('file');
  if (typeof bookId !== 'string' || typeof chapterId !== 'string' || !UUID_PATTERN.test(bookId) || !UUID_PATTERN.test(chapterId)) {
    return NextResponse.json({ error: 'bookId/chapterId tidak valid' }, { status: 400 });
  }
  if (!file || !(file instanceof Blob)) {
    return NextResponse.json({ error: 'File wajib diunggah' }, { status: 400 });
  }

  const platformSlug =
    request.headers.get(PLATFORM_SLUG_HEADER) ?? (await resolvePlatformSlugFromHost(request.headers.get('host')));
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (platformSlug) headers[PLATFORM_SLUG_HEADER] = platformSlug;

  const outgoing = new FormData();
  outgoing.append('file', file, file instanceof File ? file.name : 'lampiran.bin');

  try {
    const res = await fetch(`${API_BASE}/books/${bookId}/chapters/${chapterId}/attachments`, {
      method: 'POST',
      headers,
      body: outgoing,
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { error: text || res.statusText };
    }
    if (!res.ok) {
      const err = data as { message?: string; error?: string };
      return NextResponse.json({ error: err.message ?? err.error ?? 'Upload failed' }, { status: res.status });
    }
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Upload failed' }, { status: 500 });
  }
}
