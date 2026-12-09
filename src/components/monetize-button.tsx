'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { BadgeDollarSign, Info } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { RupiahInput } from '@/components/rupiah-input';
import { apiClient, ApiError } from '@/lib/api-client';
import type { ContentPlan, ContentPrice, ContentScopeType, StudioMonetization, UpsertContentPricePayload } from '@/lib/types';

const PLAN_LABEL: Record<ContentPlan, string> = {
  monthly: 'Bulanan',
  yearly: 'Tahunan',
  lifetime: 'Lifetime',
};

const SCOPE_PLANS: Record<ContentScopeType, ContentPlan[]> = {
  library: ['monthly', 'yearly', 'lifetime'],
  series: ['monthly', 'yearly', 'lifetime'],
  book: ['lifetime'],
};

const SCOPE_ALLOWED: Record<ContentScopeType, keyof StudioMonetization> = {
  library: 'allowLibrarySubscription',
  series: 'allowSeriesSubscription',
  book: 'allowBookPurchase',
};

const SCOPE_DESCRIPTION: Record<ContentScopeType, string> = {
  library: 'Pelanggan Studio bisa membaca semua Book di Studio Anda, termasuk Book baru.',
  series: 'Pelanggan Series bisa membaca semua Book dalam Series ini, termasuk Book yang ditambahkan nanti.',
  book: 'Sekali bayar, pembeli bisa membaca semua chapter Book ini selamanya, termasuk chapter yang terbit kemudian.',
};

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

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

function PriceRow({ label, scopeType, scopeId, plan, current, authorShare, minPrice, maxPrice, disabledReason, onSaved, onDeleted }: PriceRowProps) {
  const [value, setValue] = useState(current ? String(current.price) : '');
  const [busy, setBusy] = useState(false);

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
      setValue(String(saved.price));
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
      setValue('');
      toast.success(`${label} tidak dijual lagi.`);
    } catch (cause) {
      toast.error(errorMessage(cause, 'Harga gagal dihapus.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{label}</span>
        {current && !current.isActive && <Badge variant="secondary">Dijeda sistem</Badge>}
        {current?.isActive && <Badge>Dijual</Badge>}
      </div>
      <div className="flex items-center gap-2">
        <RupiahInput
          aria-label={`Harga ${label}`}
          placeholder="Tidak dijual"
          value={value}
          disabled={disabled}
          onValueChange={setValue}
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
      <p className="text-xs text-muted-foreground">
        {disabledReason ??
          (authorAmount !== null
            ? `Anda menerima ${rupiah.format(authorAmount)} per pembelian.`
            : `Kosongkan bila tidak dijual. Rp${minPrice.toLocaleString('id-ID')}–Rp${maxPrice.toLocaleString('id-ID')}.`)}
      </p>
    </div>
  );
}

interface MonetizeButtonProps {
  scopeType: ContentScopeType;
  /** Id Series/Book. Untuk `library` boleh dikosongkan — diambil dari Studio milik user. */
  scopeId?: string;
  /** Nama target untuk judul dialog, mis. judul Book atau nama Series. */
  targetName?: string;
  className?: string;
}

/**
 * Tombol "Monetize" di setiap target jual (Studio, Series, Book) — membuka
 * dialog atur harga. Tidak tampil bila admin Platform belum mengaktifkan
 * monetisasi atau jenis penjualan ini tidak diizinkan.
 */
export function MonetizeButton({ scopeType, scopeId, targetName, className }: MonetizeButtonProps) {
  const [overview, setOverview] = useState<StudioMonetization | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setOverview(await apiClient<StudioMonetization>('/libraries/me/monetization'));
    } catch {
      // Gagal diam-diam — tombol cukup tidak tampil; halaman utama tetap jalan.
      setOverview(null);
    }
  }, []);

  useEffect(() => {
    // Memulai request API; state diperbarui saat respons tiba.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const handleSaved = useCallback((saved: ContentPrice) => {
    setOverview((current) =>
      current
        ? { ...current, partnerReady: true, prices: [...current.prices.filter((price) => price.id !== saved.id), saved] }
        : current,
    );
  }, []);

  const handleDeleted = useCallback((priceId: string) => {
    setOverview((current) => (current ? { ...current, prices: current.prices.filter((price) => price.id !== priceId) } : current));
  }, []);

  if (!overview || !overview.platformEnabled || !overview[SCOPE_ALLOWED[scopeType]]) return null;

  const targetId = scopeType === 'library' ? overview.libraryId : scopeId;
  if (!targetId) return null;

  const prices = overview.prices.filter((price) => price.scopeType === scopeType && price.scopeId === targetId);
  const activeCount = prices.filter((price) => price.isActive).length;
  const authorShare = overview.authorSharePercentage ?? 0;
  const allFree = scopeType === 'book' && overview.allFreeBookIds.includes(targetId);
  // Harga boleh disimpan, tapi belum ditawarkan ke pembaca sampai ada chapter berbayar yang terbit.
  const noPaidChapter =
    !allFree &&
    (scopeType === 'book'
      ? overview.noPaidChapterBookIds.includes(targetId)
      : scopeType === 'series'
        ? overview.noPaidChapterSeriesIds.includes(targetId)
        : !overview.libraryHasPaidChapter);
  const title = scopeType === 'library' ? 'Langganan Studio' : scopeType === 'series' ? 'Langganan Series' : 'Jual Book';

  return (
    <>
      <Button variant={activeCount > 0 ? 'default' : 'outline'} className={className} onClick={() => setOpen(true)}>
        <BadgeDollarSign className="h-4 w-4" />
        {activeCount > 0 ? 'Dijual' : 'Monetize'}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {title}
              {targetName ? `: ${targetName}` : ''}
            </DialogTitle>
            <DialogDescription>{SCOPE_DESCRIPTION[scopeType]}</DialogDescription>
          </DialogHeader>

          <div className="flex gap-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p>
              Bagian Anda <strong className="text-foreground">{authorShare}%</strong> dari harga jual, ditetapkan admin
              Platform, dan masuk otomatis ke wallet Bagdja Anda saat pembayaran lunas. Chapter gratis tetap terbuka untuk
              semua pembaca.
              {!overview.partnerReady && ' Saat menyimpan harga pertama, Studio didaftarkan sebagai penerima di Bagdja Pay.'}
            </p>
          </div>

          {noPaidChapter && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              {scopeType === 'book'
                ? 'Book ini belum punya chapter berbayar yang terbit (semua masih di dalam batas gratis atau digratiskan). '
                : 'Belum ada Book terbit di sini yang punya chapter berbayar. '}
              Harga tetap bisa disimpan, tapi tombol Beli baru muncul untuk pembaca setelah ada chapter berbayar yang terbit.
            </p>
          )}

          <div className="space-y-2">
            {SCOPE_PLANS[scopeType].map((plan) => (
              <PriceRow
                key={plan}
                label={scopeType === 'book' ? 'Harga Book' : `Langganan ${PLAN_LABEL[plan]}`}
                scopeType={scopeType}
                scopeId={targetId}
                plan={plan}
                current={prices.find((price) => price.plan === plan)}
                authorShare={authorShare}
                minPrice={overview.minPrice}
                maxPrice={overview.maxPrice}
                disabledReason={
                  allFree
                    ? 'Semua chapter Book ini gratis. Atur jumlah chapter gratis di Edit Book agar bisa dijual.'
                    : undefined
                }
                onSaved={handleSaved}
                onDeleted={handleDeleted}
              />
            ))}
          </div>

          <Link href="/dashboard/monetization/sales" className="text-xs text-muted-foreground underline-offset-4 hover:underline">
            Lihat penjualan
          </Link>
        </DialogContent>
      </Dialog>
    </>
  );
}
