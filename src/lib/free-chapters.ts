/**
 * Cermin `free-chapters.util.ts` di bookpedia-api — jaga tetap sama.
 * Batas 0 = SEMUA chapter gratis (sentinel). Book hanya boleh melonggarkan.
 */
export function resolveEffectiveMaxFreeChapters(platformMax: number, bookMax: number | null): number {
  if (platformMax === 0) return 0;
  if (bookMax === null) return platformMax;
  if (bookMax === 0) return 0;
  return Math.max(bookMax, platformMax);
}

/** Gratis karena di dalam batas efektif (tanpa memperhitungkan flag manual). */
export function isWithinFreeLimit(effectiveMax: number, orderIndex: number): boolean {
  return effectiveMax === 0 || orderIndex <= effectiveMax;
}
