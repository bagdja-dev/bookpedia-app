'use client';

import { useEffect, useState } from 'react';

import { apiClient } from '@/lib/api-client';
import type { MyWalletDto } from '@/lib/types';

export const rupiahFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

interface WalletState {
  wallet: MyWalletDto | null;
  error: string | null;
}

/**
 * Saldo wallet personal (`GET /me/wallet`). Riwayat & aksi wallet ada di
 * Bagdja Pay (`wallet.walletUrl`), Bookpedia cuma menampilkan ringkasan.
 * `enabled=false` → tidak fetch (mis. menu avatar baru fetch saat dibuka,
 * supaya tiap halaman reader tidak memanggil Bagdja Pay).
 */
export function useMyWallet(enabled = true) {
  const [state, setState] = useState<WalletState>({ wallet: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    apiClient<MyWalletDto>('/me/wallet')
      .then((wallet) => {
        if (!cancelled) setState({ wallet, error: null });
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setState((prev) => ({
            wallet: prev.wallet,
            error: cause instanceof Error ? cause.message : 'Saldo belum dapat dimuat.',
          }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, reloadKey]);

  return {
    wallet: state.wallet,
    error: state.error,
    loading: enabled && !state.wallet && !state.error,
    reload: () => setReloadKey((key) => key + 1),
  };
}
