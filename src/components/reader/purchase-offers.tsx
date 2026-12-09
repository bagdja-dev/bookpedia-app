'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CheckCircle2, LockKeyhole, ShoppingBag } from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/hooks/use-auth';
import { apiClient } from '@/lib/api-client';
import type { BookOffersDto, ContentOfferDto, ContentPlanDto, ContentScopeTypeDto, SeriesOffersDto } from '@/lib/public-types';

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' });

const PLAN_SUFFIX: Record<ContentPlanDto, string> = {
  monthly: 'akses 1 bulan',
  yearly: 'akses 1 tahun',
  lifetime: 'akses selamanya',
};
const SCOPE_LABEL: Record<ContentScopeTypeDto, string> = {
  book: 'Beli Book ini',
  series: 'Akses Series',
  library: 'Akses semua karya Studio',
};
/** Tanpa perpanjangan otomatis — selalu "akses N", bukan "langganan". */
const PLAN_DURATION: Record<ContentPlanDto, string> = {
  monthly: 'Akses 1 bulan',
  yearly: 'Akses 1 tahun',
  lifetime: 'Akses selamanya',
};

function offerScopeLabel(offer: ContentOfferDto, onSeriesPage: boolean): string {
  if (offer.scopeType === 'library') return `Semua karya ${offer.scopeTitle}`;
  if (offer.scopeType === 'series') return onSeriesPage ? 'Semua Book di Series ini' : `Series ${offer.scopeTitle}`;
  return 'Book ini';
}

function offerDescription(offer: ContentOfferDto, onSeriesPage: boolean): string {
  return `${PLAN_DURATION[offer.plan].toLowerCase()} · ${offerScopeLabel(offer, onSeriesPage).toLowerCase()}`;
}

function accessLabel(expiresAt: string | null): string {
  return expiresAt ? `Akses aktif sampai ${dateFormat.format(new Date(expiresAt))}` : 'Anda punya akses selamanya';
}

/**
 * Dialog Radix di-portal ke `document.body`, di luar `.bookpedia-reader`
 * tempat `--reader-*` didefinisikan — tanpa ini warna di popup jatuh
 * transparan. Nilai variabel disalin dari elemen di dalam scope reader saat
 * popup dibuka, supaya tetap mengikuti tema Platform (bukan hex tetap).
 */
const READER_THEME_VARS = [
  '--reader-bg',
  '--reader-surface',
  '--reader-foreground',
  '--reader-muted',
  '--reader-border',
  '--reader-terracotta',
  '--reader-terracotta-foreground',
  '--reader-button-bg',
  '--reader-button-text',
] as const;

function readReaderTheme(element: HTMLElement | null): CSSProperties {
  if (!element) return {};
  const computed = getComputedStyle(element);
  const theme: Record<string, string> = {};
  for (const name of READER_THEME_VARS) {
    const value = computed.getPropertyValue(name).trim();
    if (value) theme[name] = value;
  }
  return theme as CSSProperties;
}

function offerKey(offer: ContentOfferDto): string {
  return `${offer.scopeType}:${offer.scopeId}:${offer.plan}`;
}

type PurchaseOffersProps = {
  platformSlug: string;
  /** `paywall` = halaman chapter terkunci; `inline` = ringkas tanpa kartu (halaman Series). */
  variant?: 'card' | 'paywall' | 'inline';
} & ({ bookSlug: string; seriesId?: never } | { seriesId: string; bookSlug?: never });

/**
 * Pilihan beli akses Book / Series / Studio untuk satu Book,
 * atau akses Series / Studio untuk satu Series (halaman Series). Tanpa perpanjangan otomatis.
 * Akses diberikan server setelah Bagdja Pay melaporkan lunas — redirect
 * kembali bukan bukti pembayaran.
 */
export function PurchaseOffers({ platformSlug, bookSlug, seriesId, variant = 'card' }: PurchaseOffersProps) {
  const isSeries = seriesId !== undefined;
  const offersPath = isSeries
    ? `/public/platforms/${encodeURIComponent(platformSlug)}/series/${encodeURIComponent(seriesId)}/offers`
    : `/public/platforms/${encodeURIComponent(platformSlug)}/books/${encodeURIComponent(bookSlug ?? '')}/offers`;
  const { isLoggedIn, loading: authLoading } = useAuth();
  const [data, setData] = useState<BookOffersDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [dialogTheme, setDialogTheme] = useState<CSSProperties>({});
  const themeSourceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    apiClient<BookOffersDto | SeriesOffersDto>(offersPath)
      .then((response) => {
        if (!cancelled) setData(response);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [offersPath, authLoading, isLoggedIn]);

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

  // Varian ringkas (halaman Series): harga di kanan judul + satu tombol Beli.
  // Lebih dari satu pilihan → popup untuk memilih masa akses.
  if (variant === 'inline') {
    if (access && !offers.length) {
      return (
        <p className="flex items-center gap-2 text-sm text-emerald-700 sm:justify-end">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {accessLabel(access.expiresAt)}
        </p>
      );
    }
    if (!offers.length) return null;

    const cheapest = offers.reduce((min, offer) => (offer.price < min.price ? offer : min), offers[0]);
    const single = offers.length === 1;
    const selectedOffer = offers.find((offer) => offerKey(offer) === selectedKey) ?? null;
    const buttonLabel = submitting !== null ? 'Membuka pembayaran…' : !isLoggedIn ? 'Masuk untuk membeli' : 'Beli';

    return (
      <div ref={themeSourceRef} className="flex flex-col gap-2 sm:items-end sm:text-right">
        {access && (
          <p className="flex items-center gap-1.5 text-xs text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            {accessLabel(access.expiresAt)}
          </p>
        )}
        <div>
          {!single && <p className="text-xs text-[var(--reader-muted)]">Mulai dari</p>}
          <p className="text-2xl font-semibold tabular-nums text-[var(--reader-foreground)]">{rupiah.format(cheapest.price)}</p>
          {single && <p className="text-xs text-[var(--reader-muted)]">{offerDescription(cheapest, isSeries)}</p>}
        </div>
        <button
          type="button"
          disabled={submitting !== null}
          onClick={() => {
            if (single) void buy(cheapest);
            else {
              setSelectedKey(offerKey(cheapest));
              setDialogTheme(readReaderTheme(themeSourceRef.current));
              setPickerOpen(true);
            }
          }}
          className="w-full rounded-full bg-[var(--reader-button-bg,var(--reader-terracotta))] px-8 py-2 text-sm font-medium text-[var(--reader-button-text,var(--reader-terracotta-foreground))] transition-opacity hover:opacity-90 disabled:opacity-60 sm:w-auto"
        >
          {access ? 'Tambah masa akses' : buttonLabel}
        </button>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

        {!single && (
          <Dialog open={pickerOpen} onOpenChange={(open) => submitting === null && setPickerOpen(open)}>
            <DialogContent
              style={dialogTheme}
              className="border-[var(--reader-border)] bg-[var(--reader-surface)] text-[var(--reader-foreground)] sm:max-w-md"
            >
              <DialogHeader>
                <DialogTitle className="text-[var(--reader-foreground)]">Pilih masa akses</DialogTitle>
                <DialogDescription className="text-[var(--reader-muted)]">
                  Akses tidak diperpanjang otomatis. Beli lagi kapan saja untuk menambah masa akses.
                </DialogDescription>
              </DialogHeader>
              <div role="radiogroup" aria-label="Pilihan pembelian" className="space-y-2">
                {offers.map((offer) => {
                  const key = offerKey(offer);
                  const selected = key === selectedKey;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setSelectedKey(key)}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left transition-colors ${
                        selected
                          ? 'border-[var(--reader-terracotta)] bg-[color-mix(in_srgb,var(--reader-terracotta)_10%,transparent)] ring-1 ring-[var(--reader-terracotta)]'
                          : 'border-[var(--reader-border)] hover:bg-[var(--reader-bg)]'
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                          selected ? 'border-[var(--reader-terracotta)]' : 'border-[var(--reader-border)]'
                        }`}
                      >
                        {selected && <span className="h-2 w-2 rounded-full bg-[var(--reader-terracotta)]" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-[var(--reader-foreground)]">{PLAN_DURATION[offer.plan]}</span>
                        <span className="block truncate text-xs text-[var(--reader-muted)]">{offerScopeLabel(offer, isSeries)}</span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-[var(--reader-foreground)]">
                        {rupiah.format(offer.price)}
                      </span>
                    </button>
                  );
                })}
              </div>
              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
              <DialogFooter>
                <button
                  type="button"
                  disabled={submitting !== null || !selectedOffer}
                  onClick={() => selectedOffer && void buy(selectedOffer)}
                  className="w-full rounded-full bg-[var(--reader-button-bg,var(--reader-terracotta))] px-6 py-2 text-sm font-medium text-[var(--reader-button-text,var(--reader-terracotta-foreground))] transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {submitting !== null
                    ? 'Membuka pembayaran…'
                    : !isLoggedIn
                      ? 'Masuk untuk membeli'
                      : selectedOffer
                        ? `Beli ${rupiah.format(selectedOffer.price)}`
                        : 'Beli'}
                </button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>
    );
  }

  if (access && variant === 'card') {
    return (
      <section className="mt-6 flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
        <p>
          {isSeries ? 'Anda punya akses penuh ke semua Book di Series ini' : 'Anda punya akses penuh ke Book ini'}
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
        {variant === 'paywall' ? 'Lanjutkan membaca' : isSeries ? 'Baca semua Book di Series ini' : 'Baca semua chapter'}
      </h2>
      <p className="mt-1 text-sm text-[var(--reader-muted)]">
        {variant === 'paywall'
          ? 'Chapter ini khusus pembeli atau pelanggan. Pilih salah satu untuk membuka semua chapter.'
          : isSeries
            ? 'Beli akses untuk membuka semua chapter berbayar di Series ini, termasuk Book yang ditambahkan nanti.'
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
