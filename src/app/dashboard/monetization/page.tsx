import { redirect } from 'next/navigation';

/**
 * Halaman "Harga & Penjualan" dipecah: harga diatur lewat tombol Monetize di
 * tiap target (Pengaturan → langganan Studio, Series, detail Book), laporan
 * ada di /dashboard/monetization/sales.
 */
export default function StudioMonetizationPage() {
  redirect('/dashboard/monetization/sales');
}
