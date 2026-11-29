'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CheckCircle2, Clock3, XCircle } from 'lucide-react';

import type { PurchaseStatusDto } from '@/lib/public-types';

const API_BASE = process.env.NEXT_PUBLIC_BOOKPEDIA_API_URL ?? 'http://localhost:5020';
const MAX_ATTEMPTS = 40;

/**
 * Halaman hasil pembelian: status diambil dari server (yang menyinkron ke
 * Bagdja Pay dan memberi akses) — redirect kembali bukan bukti pembayaran.
 */
export function PurchaseStatus({ platformSlug, statusToken }: { platformSlug: string; statusToken: string }) {
  const [result, setResult] = useState<PurchaseStatusDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;

    async function check() {
      try {
        const response = await fetch(
          `${API_BASE}/public/platforms/${encodeURIComponent(platformSlug)}/purchases/status/${encodeURIComponent(statusToken)}`,
          { cache: 'no-store' },
        );
        const payload = (await response.json().catch(() => null)) as (PurchaseStatusDto & { message?: string }) | null;
        if (!response.ok || !payload?.status) {
          throw new Error(payload?.message ?? 'Status pembelian belum dapat diperiksa.');
        }
        if (cancelled) return;
        setResult(payload);
        setError(null);
        const waiting = payload.status === 'PENDING' || payload.status === 'INITIALIZING' || (payload.status === 'PAID' && !payload.accessGranted);
        if (waiting && attempts < MAX_ATTEMPTS) {
          attempts += 1;
          timer = setTimeout(() => void check(), 3000);
        } else if (waiting) {
          setTimedOut(true);
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Status pembelian belum dapat diperiksa.');
      }
    }

    void check();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [platformSlug, statusToken]);

  const granted = Boolean(result?.accessGranted);
  const failed = result?.status === 'FAILED' || result?.status === 'EXPIRED' || result?.status === 'CANCELLED';

  return (
    <section className="mx-auto max-w-xl rounded-2xl border border-[var(--reader-border)] bg-[var(--reader-surface)] p-6 text-center sm:p-8">
      {granted ? (
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
      ) : failed ? (
        <XCircle className="mx-auto h-12 w-12 text-red-600" />
      ) : (
        <Clock3 className="mx-auto h-12 w-12 text-[var(--reader-mustard)]" />
      )}
      <h1 className="mt-4 text-2xl font-semibold text-[var(--reader-foreground)]" style={{ fontFamily: 'var(--font-source-serif)' }}>
        {granted ? 'Pembelian berhasil' : failed ? 'Pembayaran belum berhasil' : 'Memeriksa pembayaran'}
      </h1>
      {result?.itemTitle && <p className="mt-1 text-sm font-medium text-[var(--reader-foreground)]">{result.itemTitle}</p>}
      <p className="mt-2 text-sm text-[var(--reader-muted)]">
        {granted
          ? 'Akses Anda sudah aktif. Selamat membaca!'
          : failed
            ? 'Pembayaran tidak tercatat sebagai berhasil. Anda dapat mencoba lagi dari halaman Book.'
            : timedOut
              ? 'Pembayaran masih menunggu konfirmasi. Akses akan aktif otomatis setelah pembayaran terkonfirmasi; buka "Pembelian Saya" untuk memeriksa.'
              : 'Status pembayaran sedang dikonfirmasi oleh Bagdja Pay.'}
      </p>
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {result?.continuePath && (
          <Link href={result.continuePath} className="rounded-full bg-[var(--reader-terracotta)] px-4 py-2 text-sm font-medium text-[var(--reader-terracotta-foreground)]">
            {granted ? 'Mulai membaca' : 'Kembali'}
          </Link>
        )}
        <Link href="/my/purchases" className="rounded-full border border-[var(--reader-border)] px-4 py-2 text-sm text-[var(--reader-foreground)] hover:border-[var(--reader-terracotta)]">
          Pembelian Saya
        </Link>
      </div>
    </section>
  );
}
