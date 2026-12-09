'use client';

import { ExternalLink, Wallet } from 'lucide-react';

import { rupiahFormat, useMyWallet } from '@/hooks/use-my-wallet';

/** Kartu saldo di Pembelian Saya — detail & riwayat dibuka di Bagdja Pay. */
export function ReaderWalletCard() {
  const { wallet, error, loading } = useMyWallet();

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-[var(--reader-border)] bg-[var(--reader-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <Wallet className="h-5 w-5 text-[var(--reader-terracotta)]" />
        <div>
          <p className="text-xs uppercase tracking-wider text-[var(--reader-muted)]">Saldo Bagdja Pay</p>
          {error && !wallet ? (
            <p className="text-sm text-red-700">{error}</p>
          ) : (
            <p className="text-xl font-semibold text-[var(--reader-foreground)]">
              {loading ? '…' : rupiahFormat.format(wallet?.balance ?? 0)}
            </p>
          )}
        </div>
      </div>
      {wallet && (
        <a
          href={wallet.walletUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--reader-terracotta)] underline"
        >
          Lihat detail & riwayat <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}
    </section>
  );
}
