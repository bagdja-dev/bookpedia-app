'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Loader2, ShoppingBag } from 'lucide-react';

import { useAuth } from '@/hooks/use-auth';
import { apiClient } from '@/lib/api-client';
import type { ContentOrderStatusDto, ContentScopeTypeDto, MyPurchasesDto } from '@/lib/public-types';

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' });

const SCOPE_LABEL: Record<ContentScopeTypeDto, string> = {
  book: 'Book',
  series: 'Langganan Series',
  library: 'Langganan Studio',
};
const STATUS_LABEL: Record<ContentOrderStatusDto, string> = {
  INITIALIZING: 'Disiapkan',
  PENDING: 'Menunggu pembayaran',
  PAID: 'Lunas',
  FAILED: 'Gagal',
  EXPIRED: 'Kedaluwarsa',
  CANCELLED: 'Dibatalkan',
};

export function MyPurchases({ platformSlug }: { platformSlug: string }) {
  const { isLoggedIn, loading: authLoading } = useAuth();
  const [data, setData] = useState<MyPurchasesDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !isLoggedIn) return;
    let cancelled = false;
    apiClient<MyPurchasesDto>(`/public/platforms/${encodeURIComponent(platformSlug)}/me/purchases`)
      .then((response) => {
        if (!cancelled) setData(response);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Pembelian gagal dimuat.');
      });
    return () => {
      cancelled = true;
    };
  }, [platformSlug, authLoading, isLoggedIn]);

  if (!authLoading && !isLoggedIn) {
    return (
      <p className="text-sm text-[var(--reader-muted)]">
        <Link className="underline" href="/auth/login?next=%2Fmy%2Fpurchases">Masuk</Link> untuk melihat pembelian Anda.
      </p>
    );
  }
  if (error) return <p role="alert" className="text-sm text-red-700">{error}</p>;
  if (!data) return <Loader2 className="h-5 w-5 animate-spin text-[var(--reader-muted)]" aria-label="Memuat" />;

  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 text-lg font-semibold text-[var(--reader-foreground)]" style={{ fontFamily: 'var(--font-source-serif)' }}>
          Akses saya
        </h2>
        {data.entitlements.length === 0 ? (
          <p className="text-sm text-[var(--reader-muted)]">Belum ada pembelian atau langganan.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {data.entitlements.map((item) => (
              <li key={`${item.scopeType}:${item.scopeId}`} className="rounded-xl border border-[var(--reader-border)] bg-[var(--reader-surface)] p-4">
                <p className="text-xs uppercase tracking-wider text-[var(--reader-terracotta)]">{SCOPE_LABEL[item.scopeType]}</p>
                <p className="truncate font-medium text-[var(--reader-foreground)]">{item.scopeTitle}</p>
                <p className={`mt-1 text-xs ${item.active ? 'text-emerald-700' : 'text-[var(--reader-muted)]'}`}>
                  {item.expiresAt === null
                    ? 'Selamanya'
                    : item.active
                      ? `Aktif sampai ${dateFormat.format(new Date(item.expiresAt))}`
                      : `Berakhir ${dateFormat.format(new Date(item.expiresAt))}`}
                </p>
                {item.path && (
                  <Link href={item.path} className="mt-3 inline-block text-sm font-medium text-[var(--reader-terracotta)] underline">
                    {item.active ? 'Baca' : 'Perpanjang'}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-[var(--reader-foreground)]" style={{ fontFamily: 'var(--font-source-serif)' }}>
          Riwayat pembayaran
        </h2>
        {data.orders.length === 0 ? (
          <p className="text-sm text-[var(--reader-muted)]">Belum ada riwayat.</p>
        ) : (
          <ul className="divide-y divide-[var(--reader-border)] rounded-xl border border-[var(--reader-border)]">
            {data.orders.map((order) => (
              <li key={order.id} className="flex flex-col gap-1 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--reader-foreground)]">{order.itemTitle}</p>
                  <p className="text-xs text-[var(--reader-muted)]">{dateFormat.format(new Date(order.createdAt))}</p>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className="tabular-nums text-[var(--reader-foreground)]">{rupiah.format(order.price)}</span>
                  <span className={order.status === 'PAID' ? 'text-emerald-700' : 'text-[var(--reader-muted)]'}>
                    {STATUS_LABEL[order.status]}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function MyPurchasesHeader() {
  return (
    <h1 className="mb-6 flex items-center gap-2 text-2xl font-semibold text-[var(--reader-foreground)]" style={{ fontFamily: 'var(--font-source-serif)' }}>
      <ShoppingBag className="h-6 w-6" /> Pembelian Saya
    </h1>
  );
}
