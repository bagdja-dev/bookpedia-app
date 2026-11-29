'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { BadgeDollarSign, BookOpen, Info, Rows3, Store } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiClient, ApiError } from '@/lib/api-client';
import type {
  Book,
  ContentPlan,
  ContentPrice,
  ContentScopeType,
  SeriesSummary,
  StudioMonetization,
  UpsertContentPricePayload,
} from '@/lib/types';

const PLAN_LABEL: Record<ContentPlan, string> = {
  monthly: 'Bulanan',
  yearly: 'Tahunan',
  lifetime: 'Lifetime',
};
const SUBSCRIPTION_PLANS: ContentPlan[] = ['monthly', 'yearly', 'lifetime'];

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

function priceKey(scopeType: ContentScopeType, scopeId: string, plan: ContentPlan): string {
  return `${scopeType}:${scopeId}:${plan}`;
}

function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof ApiError || cause instanceof Error ? cause.message : fallback;
}

interface PriceRowProps {
  label: string;
  scopeType: ContentScopeType;
  scopeId: string;
  plan: ContentPlan;
  current: ContentPrice | undefined;
  authorShare: number;
  minPrice: number;
  maxPrice: number;
  disabledReason?: string;
  onSaved: (price: ContentPrice) => void;
  onDeleted: (priceId: string) => void;
}

function PriceRow({
  label,
  scopeType,
  scopeId,
  plan,
  current,
  authorShare,
  minPrice,
  maxPrice,
  disabledReason,
  onSaved,
  onDeleted,
}: PriceRowProps) {
  const [value, setValue] = useState(current ? String(current.price) : '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setValue(current ? String(current.price) : '');
  }, [current]);

  const amount = Number(value);
  const valid = Number.isInteger(amount) && amount >= minPrice && amount <= maxPrice;
  const changed = current ? amount !== current.price || !current.isActive : value.trim() !== '';
  const authorAmount = valid ? Math.floor((amount * authorShare) / 100) : null;
  const disabled = Boolean(disabledReason) || busy;

  async function save() {
    setBusy(true);
    try {
      const payload: UpsertContentPricePayload = { scopeType, scopeId, plan, price: amount };
      const saved = await apiClient<ContentPrice>('/libraries/me/monetization/prices', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      onSaved(saved);
      toast.success(`Harga ${label.toLowerCase()} disimpan.`);
    } catch (cause) {
      toast.error(errorMessage(cause, 'Harga gagal disimpan.'));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!current) return;
    setBusy(true);
    try {
      await apiClient(`/libraries/me/monetization/prices/${current.id}`, { method: 'DELETE' });
      onDeleted(current.id);
      toast.success(`${label} tidak dijual lagi.`);
    } catch (cause) {
      toast.error(errorMessage(cause, 'Harga gagal dihapus.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">{label}</span>
          {current && !current.isActive && <Badge variant="secondary">Dijeda sistem</Badge>}
          {current?.isActive && <Badge>Dijual</Badge>}
        </div>
        <p className="text-xs text-muted-foreground">
          {disabledReason ??
            (authorAmount !== null
              ? `Anda menerima ${rupiah.format(authorAmount)} per pembelian.`
              : `Kosongkan bila tidak dijual. Rp${minPrice.toLocaleString('id-ID')}–Rp${maxPrice.toLocaleString('id-ID')}.`)}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Input
          aria-label={`Harga ${label}`}
          type="number"
          inputMode="numeric"
          min={minPrice}
          max={maxPrice}
          step={1000}
          placeholder="Tidak dijual"
          className="w-full sm:w-36"
          value={value}
          disabled={disabled}
          onChange={(event) => setValue(event.target.value)}
        />
        <Button size="sm" disabled={disabled || !valid || !changed} onClick={() => void save()}>
          {current && !current.isActive && !changed ? 'Aktifkan' : 'Simpan'}
        </Button>
        {current && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void remove()}>
            Hapus
          </Button>
        )}
      </div>
    </div>
  );
}

function Section({ icon: Icon, title, description, children }: {
  icon: typeof Store;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold"><Icon className="h-4 w-4" /> {title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

export default function StudioMonetizationPage() {
  const [overview, setOverview] = useState<StudioMonetization | null>(null);
  const [series, setSeries] = useState<SeriesSummary[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [overviewRes, seriesRes, booksRes] = await Promise.all([
        apiClient<StudioMonetization>('/libraries/me/monetization'),
        apiClient<SeriesSummary[]>('/series'),
        apiClient<Book[]>('/books'),
      ]);
      setOverview(overviewRes);
      setSeries(seriesRes);
      setBooks(booksRes);
    } catch (cause) {
      setLoadError(errorMessage(cause, 'Data harga gagal dimuat.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const priceMap = useMemo(() => {
    const map = new Map<string, ContentPrice>();
    overview?.prices.forEach((price) => map.set(priceKey(price.scopeType, price.scopeId, price.plan), price));
    return map;
  }, [overview]);

  const handleSaved = useCallback((saved: ContentPrice) => {
    setOverview((current) =>
      current
        ? {
            ...current,
            partnerReady: true,
            prices: [...current.prices.filter((price) => price.id !== saved.id), saved],
          }
        : current,
    );
  }, []);

  const handleDeleted = useCallback((priceId: string) => {
    setOverview((current) =>
      current ? { ...current, prices: current.prices.filter((price) => price.id !== priceId) } : current,
    );
  }, []);

  if (loading) return <p className="text-sm text-muted-foreground">Memuat harga…</p>;
  if (loadError || !overview) {
    return (
      <div className="space-y-3 rounded-xl border border-destructive/40 p-4">
        <p className="text-sm">{loadError ?? 'Data harga gagal dimuat.'}</p>
        <Button variant="outline" size="sm" onClick={() => void load()}>Coba lagi</Button>
      </div>
    );
  }

  const authorShare = overview.authorSharePercentage ?? 0;
  const rowProps = {
    authorShare,
    minPrice: overview.minPrice,
    maxPrice: overview.maxPrice,
    onSaved: handleSaved,
    onDeleted: handleDeleted,
  };
  const allFree = new Set(overview.allFreeBookIds);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="flex items-center gap-2 text-2xl font-semibold"><BadgeDollarSign className="h-6 w-6" /> Harga & Penjualan</h1>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/monetization/sales">Lihat penjualan</Link>
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Jual langganan Studio, langganan Series, atau Book. Pembaca membayar lewat Bagdja Pay, dan bagian Anda masuk
          otomatis ke wallet Bagdja Anda saat pembayaran lunas.
        </p>
      </div>

      {!overview.platformEnabled ? (
        <div className="flex gap-3 rounded-xl border p-4 text-sm">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>Monetisasi belum diaktifkan oleh admin Platform. Harga dapat diatur setelah admin mengaktifkannya.</p>
        </div>
      ) : (
        <>
          <div className="flex gap-3 rounded-xl border bg-muted/40 p-4 text-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Bagian Anda <strong>{authorShare}%</strong> dari setiap harga jual, ditetapkan admin Platform. Chapter
              gratis tetap terbuka untuk semua pembaca; chapter setelahnya hanya untuk pembeli/pelanggan.
              {!overview.partnerReady && ' Saat Anda menyimpan harga pertama, Studio didaftarkan sebagai penerima di Bagdja Pay.'}
            </p>
          </div>

          {overview.allowLibrarySubscription && (
            <Section icon={Store} title="Langganan Studio" description="Akses ke semua Book di Studio Anda, termasuk Book baru.">
              {SUBSCRIPTION_PLANS.map((plan) => (
                <PriceRow
                  key={plan}
                  label={`Langganan ${PLAN_LABEL[plan]}`}
                  scopeType="library"
                  scopeId={overview.libraryId}
                  plan={plan}
                  current={priceMap.get(priceKey('library', overview.libraryId, plan))}
                  {...rowProps}
                />
              ))}
            </Section>
          )}

          {overview.allowSeriesSubscription && (
            <Section icon={Rows3} title="Langganan Series" description="Akses ke semua Book dalam satu Series, termasuk Book yang ditambahkan nanti.">
              {series.length === 0 && <p className="text-sm text-muted-foreground">Belum ada Series di Studio Anda.</p>}
              {series.map((item) => (
                <div key={item.id} className="space-y-2">
                  <p className="text-sm font-medium">{item.nama} <span className="text-muted-foreground">· {item.bookCount} Book</span></p>
                  {SUBSCRIPTION_PLANS.map((plan) => (
                    <PriceRow
                      key={plan}
                      label={`${PLAN_LABEL[plan]}`}
                      scopeType="series"
                      scopeId={item.id}
                      plan={plan}
                      current={priceMap.get(priceKey('series', item.id, plan))}
                      {...rowProps}
                    />
                  ))}
                </div>
              ))}
            </Section>
          )}

          {overview.allowBookPurchase && (
            <Section icon={BookOpen} title="Beli Book" description="Sekali bayar, akses selamanya ke Book ini termasuk chapter yang terbit kemudian.">
              {books.length === 0 && <p className="text-sm text-muted-foreground">Belum ada Book di Studio Anda.</p>}
              {books.map((book) => (
                <PriceRow
                  key={book.id}
                  label={book.judul}
                  scopeType="book"
                  scopeId={book.id}
                  plan="lifetime"
                  current={priceMap.get(priceKey('book', book.id, 'lifetime'))}
                  disabledReason={
                    allFree.has(book.id)
                      ? 'Semua chapter Book ini gratis. Atur jumlah chapter gratis di pengaturan Book agar bisa dijual.'
                      : undefined
                  }
                  {...rowProps}
                />
              ))}
            </Section>
          )}
        </>
      )}
    </div>
  );
}
