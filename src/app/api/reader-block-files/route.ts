/**
 * Route BFF unggah file bukti pembaca untuk blok interaktif (konten edukasi
 * fase 3). Terpisah dari `app/api/proxy` karena proxy membaca body sebagai
 * teks (merusak multipart) — pola sama `app/api/chapter-attachments/route.ts`.
 */
import { NextRequest, NextResponse } from 'next/server';

import { getSession } from '@/lib/session';

const API_BASE = process.env.NEXT_PUBLIC_BOOKPEDIA_API_URL ?? 'http://localhost:5020';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,199}$/i;

export async function POST(request: NextRequest) {
  const { token } = await getSession();
  if (!token) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

  let incoming: FormData;
  try {
    incoming = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid form data' }, { status: 400 });
  }

  const platformSlug = incoming.get('platformSlug');
  const bookSlug = incoming.get('bookSlug');
  const orderIndex = incoming.get('orderIndex');
  const blockId = incoming.get('blockId');
  const file = incoming.get('file');
  if (
    typeof platformSlug !== 'string' ||
    typeof bookSlug !== 'string' ||
    typeof orderIndex !== 'string' ||
    typeof blockId !== 'string' ||
    !SLUG_PATTERN.test(platformSlug) ||
    !SLUG_PATTERN.test(bookSlug) ||
    !/^\d{1,6}$/.test(orderIndex) ||
    !UUID_PATTERN.test(blockId)
  ) {
    return NextResponse.json({ error: 'Parameter tidak valid' }, { status: 400 });
  }
  if (!file || !(file instanceof Blob)) return NextResponse.json({ error: 'File wajib diunggah' }, { status: 400 });

  const outgoing = new FormData();
  outgoing.append('file', file, file instanceof File ? file.name : 'bukti.bin');

  try {
    const res = await fetch(
      `${API_BASE}/public/platforms/${platformSlug}/books/${bookSlug}/chapters/${orderIndex}/blocks/${blockId}/files`,
      { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: outgoing },
    );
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
