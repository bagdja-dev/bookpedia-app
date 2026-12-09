'use client';

import { ExternalLink, RefreshCw, Wallet } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { rupiahFormat, useMyWallet } from '@/hooks/use-my-wallet';

/**
 * Kartu saldo wallet personal di Studio. Hasil penjualan penulis masuk ke
 * wallet ini; riwayat, top up, dan tarik dana dibuka di Bagdja Pay.
 */
export function WalletBalanceCard() {
  const { wallet, error, loading, reload } = useMyWallet();
  const pending = wallet ? wallet.heldBalance + wallet.withdrawalHeldBalance : 0;

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-primary/10 p-2 text-primary">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Saldo Bagdja Pay</p>
            {error && !wallet ? (
              <p className="mt-1 text-sm text-destructive">{error}</p>
            ) : (
              <p className="mt-1 text-2xl font-semibold">
                {loading ? '…' : rupiahFormat.format(wallet?.balance ?? 0)}
              </p>
            )}
            {pending > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                {rupiahFormat.format(pending)} masih tertahan / dalam proses penarikan
              </p>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="icon" onClick={reload} aria-label="Muat ulang saldo">
            <RefreshCw className="h-4 w-4" />
          </Button>
          {wallet && (
            <Button asChild variant="outline">
              <a href={wallet.walletUrl} target="_blank" rel="noopener noreferrer">
                Lihat detail <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
