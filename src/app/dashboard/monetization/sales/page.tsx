'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChartColumn, CircleOff } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { usePlatformContext } from '@/context/platform-context';
import { apiClient, ApiError } from '@/lib/api-client';
import type { StudioSales } from '@/lib/types';

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
const PAGE_SIZE = 20;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export default function StudioSalesPage() {
  const { config } = usePlatformContext();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<StudioSales | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError(null);
    try {
      setData(await apiClient<StudioSales>(`/libraries/me/monetization/sales?page=${targetPage}&limit=${PAGE_SIZE}`));
    } catch (cause) {
      setError(cause instanceof ApiError || cause instanceof Error ? cause.message : 'Penjualan gagal dimuat.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(page);
  }, [load, page]);

  const totalPages = data ? Math.max(1, Math.ceil(data.orders.total / data.orders.limit)) : 1;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-semibold"><ChartColumn className="h-6 w-6" /> Penjualan</h1>
        <p className="text-sm text-muted-foreground">
          Bagian Anda masuk otomatis ke wallet Bagdja Anda saat pembayaran lunas. Harga diatur lewat tombol
          Monetize di Pengaturan (langganan Studio), di halaman Series, dan di detail Book.
        </p>
      </div>

      {/* Menu Penjualan disembunyikan saat monetisasi OFF; halaman ini tetap bisa dibuka lewat URL. */}
      {!config.monetizationEnabled && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <CircleOff className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <span className="font-medium">Monetisasi sudah dinonaktifkan oleh admin Platform.</span> Penjualan baru
            berhenti dan harga tidak bisa diubah. Riwayat penjualan dan bagian Anda di bawah tetap bisa dilihat.
          </p>
        </div>
      )}

      {error && (
        <div className="space-y-3 rounded-xl border border-destructive/40 p-4">
          <p className="text-sm">{error}</p>
          <Button variant="outline" size="sm" onClick={() => void load(page)}>Coba lagi</Button>
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Bagian Anda (total)" value={rupiah.format(data.summary.authorAmount)} />
            <Stat label="Bagian Anda (30 hari)" value={rupiah.format(data.summary.authorAmountLast30Days)} />
            <Stat label="Pembelian lunas" value={data.summary.paidCount.toLocaleString('id-ID')} />
            <Stat label="Penjualan kotor" value={rupiah.format(data.summary.grossAmount)} hint="Sebelum dibagi dengan Platform & fee" />
            <Stat label="Pembaca berakses aktif" value={data.summary.activeReaders.toLocaleString('id-ID')} />
          </div>

          <section className="rounded-xl border">
            <h2 className="border-b p-4 text-base font-semibold">Pembelian lunas</h2>
            {data.orders.data.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">Belum ada pembelian.</p>
            ) : (
              <ul className="divide-y">
                {data.orders.data.map((order) => (
                  <li key={order.id} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{order.itemTitle}</p>
                      <p className="text-xs text-muted-foreground">
                        {dateFormat.format(new Date(order.paidAt ?? order.createdAt))} · harga {rupiah.format(order.price)}
                      </p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums text-emerald-700">
                      +{rupiah.format(order.authorAmount)}
                      <span className="ml-1 text-xs font-normal text-muted-foreground">({order.authorSharePercentage}%)</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3">
              <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>Sebelumnya</Button>
              <span className="text-sm text-muted-foreground">Halaman {page} / {totalPages}</span>
              <Button variant="outline" size="sm" disabled={page >= totalPages || loading} onClick={() => setPage(page + 1)}>Berikutnya</Button>
            </div>
          )}
        </>
      )}
      {loading && !data && <p className="text-sm text-muted-foreground">Memuat penjualan…</p>}
    </div>
  );
}
