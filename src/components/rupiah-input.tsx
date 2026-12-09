'use client';

import { useLayoutEffect, useRef, type ComponentProps } from 'react';

import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/** Batas digit supaya angka tetap aman di Number (jauh di atas harga maksimal). */
const MAX_DIGITS = 12;

/** "150000" → "150.000". String kosong tetap kosong. */
export function formatRupiahDigits(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Ambil digit saja, buang nol di depan, batasi panjang. */
function normalizeDigits(raw: string): string {
  return raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, MAX_DIGITS);
}

type RupiahInputProps = Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type' | 'inputMode'> & {
  /** Nilai mentah berupa digit saja, mis. "150000"; "" = kosong. */
  value: string;
  /** Dipanggil dengan digit saja (tanpa titik/Rp). */
  onValueChange: (digits: string) => void;
};

/**
 * Input nominal Rupiah dengan masking pemisah ribuan ("Rp 150.000").
 * Nilai yang disimpan pemanggil tetap digit polos, jadi validasi & payload API tidak berubah.
 */
export function RupiahInput({ value, onValueChange, className, disabled, ...props }: RupiahInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  // Jumlah digit di kiri kursor sebelum format ulang — dipakai untuk memulihkan posisi kursor.
  const pendingCaretDigits = useRef<number | null>(null);

  const display = formatRupiahDigits(value);

  useLayoutEffect(() => {
    const input = inputRef.current;
    const digitsBefore = pendingCaretDigits.current;
    if (!input || digitsBefore === null || document.activeElement !== input) return;
    pendingCaretDigits.current = null;
    let position = 0;
    let seen = 0;
    while (position < display.length && seen < digitsBefore) {
      if (/\d/.test(display[position])) seen += 1;
      position += 1;
    }
    input.setSelectionRange(position, position);
  }, [display]);

  return (
    <div className="relative flex-1">
      <span
        className={cn(
          'pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground',
          disabled && 'opacity-50',
        )}
      >
        Rp
      </span>
      <Input
        {...props}
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        disabled={disabled}
        className={cn('pl-9 tabular-nums', className)}
        value={display}
        onChange={(event) => {
          const raw = event.target.value;
          const caret = event.target.selectionStart ?? raw.length;
          const digitsBeforeCaret = normalizeDigits(raw.slice(0, caret)).length;
          const next = normalizeDigits(raw);
          // Nol di depan yang terbuang menggeser kursor; jangan melewati panjang angka.
          pendingCaretDigits.current = Math.min(digitsBeforeCaret, next.length);
          onValueChange(next);
        }}
      />
    </div>
  );
}
