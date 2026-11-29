'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, LockKeyhole, ShoppingBag } from 'lucide-react';

import { useAuth } from '@/hooks/use-auth';
import { apiClient } from '@/lib/api-client';
import type { BookOffersDto, ContentOfferDto, ContentPlanDto, ContentScopeTypeDto } from '@/lib/public-types';

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' });

const PLAN_SUFFIX: Record<ContentPlanDto, string> = {
  monthly: '/ bulan',
  yearly: '/ tahun',
  lifetime: 'sekali bayar',
};
const SCOPE_LABEL: Record<ContentScopeTypeDto, string> = {
  book: 'Beli Book ini',
  series: 'Langganan Series',
  library: 'Langganan Studio',
};

function offerKey(offer: ContentOfferDto): string {
  return `${offer.scopeType}:${offer.scopeId}:${offer.plan}`;
}

interface PurchaseOffersProps {
  platformSlug: string;
  bookSlug: string;
  /** `paywall` = ditampilkan di halaman chapter terkunci. */
  variant?: 'card' | 'paywall';
}

/**
 * Pilihan beli Book / langganan Series / langganan Studio untuk satu Book.
 * Akses diberikan server setelah Bagdja Pay melaporkan lunas — redirect
 * kembali bukan bukti pembayaran.
 */
export function PurchaseOffers({ platformSlug, bookSlug, variant = 'card' }: PurchaseOffersProps) {
  const { isLoggedIn, loading: authLoading } = useAuth();
  const [data, setData] = useState<BookOffersDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    apiClient<BookOffersDto>(
      `/public/platforms/${encodeURIComponent(platformSlug)}/books/${encodeURIComponent(bookSlug)}/offers`,
    )
      .then((response) => {
        if (!cancelled) setData(response);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [platformSlug, bookSlug, authLoading, isLoggedIn]);

  async function buy(offer: ContentOfferDto) {
    if (!isLoggedIn) {
      const next = `${window.location.pathname}${window.location.search}`;
      window.location.assign(`/auth/login?force_login=1&next=${encodeURIComponent(next)}`);
      return;
    }
    setSubmitting(offerKey(offer));
    setError(null);
    try {
      const payload = await apiClient<{ checkoutUrl?: string }>(
        `/public/platforms/${encodeURIComponent(platformSlug)}/purchases`,
        {
          method: 'POST',
          body: JSON.stringify({ scopeType: offer.scopeType, scopeId: offer.scopeId, plan: offer.plan }),
        },
      );
      if (!payload.checkoutUrl) throw new Error('Checkout gagal dibuat.');
      window.location.assign(payload.checkoutUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Checkout gagal dibuat.');
      setSubmitting(null);
    }
  }

  if (!data || !data.monetized || data.isOwner) return null;

  const { access, offers } = data;
  if (access && variant === 'card') {
    return (
      <section className="mt-6 flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
        <p>
          Anda punya akses penuh ke Book ini
          {access.expiresAt ? ` sampai ${dateFormat.format(new Date(access.expiresAt))}` : ' selamanya'}.
        </p>
      </section>
    );
  }
  if (!offers.length) {
    return variant === 'paywall' ? (
      <p className="rounded-2xl border border-[var(--reader-border)] p-4 text-sm text-[var(--reader-muted)]">
        Chapter ini khusus pembeli atau pelanggan, tetapi belum ada pilihan pembelian yang tersedia.
      </p>
    ) : null;
  }

  return (
    <section className="mt-6 w-full rounded-2xl border border-[var(--reader-border)] bg-[var(--reader-surface)] p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--reader-foreground)]" style={{ fontFamily: 'var(--font-source-serif)' }}>
        {variant === 'paywall' ? <LockKeyhole className="h-5 w-5" /> : <ShoppingBag className="h-5 w-5" />}
        {variant === 'paywall' ? 'Lanjutkan membaca' : 'Baca semua chapter'}
      </h2>
      <p className="mt-1 text-sm text-[var(--reader-muted)]">
        {variant === 'paywall'
          ? 'Chapter ini khusus pembeli atau pelanggan. Pilih salah satu untuk membuka semua chapter.'
          : 'Beberapa chapter pertama gratis. Pilih salah satu untuk membuka semua chapter.'}
        {access?.expiresAt ? ` Akses Anda berakhir ${dateFormat.format(new Date(access.expiresAt))}.` : ''}
      </p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {offers.map((offer) => (
          <li key={offerKey(offer)} className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--reader-border)] p-4">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wider text-[var(--reader-terracotta)]">{SCOPE_LABEL[offer.scopeType]}</p>
              {offer.scopeType !== 'book' && (
                <p className="truncate text-sm font-medium text-[var(--reader-foreground)]">{offer.scopeTitle}</p>
              )}
              <p className="mt-1 text-lg font-semibold text-[var(--reader-foreground)]">
                {rupiah.format(offer.price)} <span className="text-xs font-normal text-[var(--reader-muted)]">{PLAN_SUFFIX[offer.plan]}</span>
              </p>
            </div>
            <button
              type="button"
              disabled={submitting !== null}
              onClick={() => void buy(offer)}
              className="rounded-full bg-[var(--reader-terracotta)] px-4 py-2 text-sm font-medium text-[var(--reader-terracotta-foreground)] disabled:opacity-60"
            >
              {submitting === offerKey(offer) ? 'Membuka pembayaran…' : isLoggedIn ? 'Beli' : 'Masuk untuk membeli'}
            </button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <p className="mt-3 text-xs text-[var(--reader-muted)]">
        Pembayaran lewat Bagdja Pay (transfer, e-wallet, atau saldo Bagdja). Akses aktif setelah pembayaran terkonfirmasi.
      </p>
    </section>
  );
}
