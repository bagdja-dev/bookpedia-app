/**
 * Kontrak `bookpedia-api` — lihat plan/bookpedia/execution-plan.md Fase 0.
 * JANGAN diubah sepihak dari sisi Studio; kontrak ini disepakati bersama
 * backend (dikerjakan paralel).
 */
import type { CategorySummaryDto, GenreDto, TagDto } from './public-types';

export interface Library {
  id: string;
  platformId: string | null;
  ownerUserId: string;
  nama: string;
  slug: string;
  deskripsi: string | null;
  coverUrl: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  seoH1: string | null;
  seoOgTitle: string | null;
  seoOgDescription: string | null;
  seoOgType: 'website' | 'book' | 'profile' | null;
  seoPrefix: string | null;
  seoSuffix: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLibraryPayload {
  /** Slug Platform tempat Library ini dibuat (Fase 4, §4.2) — dari usePlatformContext(). */
  platformSlug: string;
  nama: string;
  slug: string;
  deskripsi?: string;
  coverUrl?: string;
}

// Catatan: `PATCH /libraries/me` TIDAK menerima `slug` (kontrak backend) —
// slug dipakai di URL publik /library/{slug}, hanya ditentukan saat create.
export interface UpdateLibraryPayload {
  nama?: string;
  deskripsi?: string;
  coverUrl?: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoH1?: string | null;
  seoOgTitle?: string | null;
  seoOgDescription?: string | null;
  seoOgType?: 'website' | 'book' | 'profile' | null;
  seoPrefix?: string | null;
  seoSuffix?: string | null;
}

export interface LibraryAnalyticsBook {
  bookId: string;
  title: string;
  views: number;
  published: boolean;
}

export interface LibraryAnalyticsDay {
  date: string;
  views: number;
  readers: number;
  readingSessions: number;
  readerGrowth: number;
  readingGrowth: number;
}

export interface LibraryAnalyticsResponse {
  totalBooks: number;
  publishedBooks: number;
  totalReaders: number;
  totalViews: number;
  totalLikes: number;
  totalComments: number;
  averageRating: number;
  topBooks: LibraryAnalyticsBook[];
  daily: LibraryAnalyticsDay[];
  recentActivities: Array<{
    title: string;
    detail: string;
    activityAt: string;
    type: string;
  }>;
}

export type BookStatus = 'draft' | 'ongoing' | 'completed';
export type ChapterStatus = 'draft' | 'published';
/** original (default) / translation / adaptation — Book terjemahan/adaptasi karya orang lain. */
export type BookType = 'original' | 'translation' | 'adaptation';
export interface OriginalWorkLink {
  label: string;
  link: string;
}

export interface Book {
  id: string;
  libraryId: string;
  judul: string;
  slug: string;
  sinopsis: string | null;
  genre: GenreDto | null;
  category: CategorySummaryDto | null;
  /** Fase 6 — Tag bebas milik Book ini. */
  tags: TagDto[];
  /** Series milik Book ini, opsional. */
  series: {
    id: string;
    nama: string;
  } | null;
  coverUrl: string | null;
  status: BookStatus;
  bookType: BookType;
  /** Nama penulis asli — relevan kalau `bookType` bukan 'original'. */
  originalAuthor: string | null;
  /** Judul karya asli — relevan kalau `bookType` bukan 'original'. */
  originalTitle: string | null;
  /** Tautan karya asli beserta label tampilannya. */
  originalLinks: OriginalWorkLink[];
  /** Tautan pertama, untuk kompatibilitas klien lama. */
  originalLink: string | null;
  /** Saklar publikasi level Book, terpisah dari `status` di atas dan dari status publish per-Chapter. */
  publishedAt: string | null;
  /** Alasan Book diturunkan sistem, mis. `monetization_disabled` (admin mematikan monetisasi). */
  unpublishedReason: string | null;
  /** Fase 5 (SEO) — override "Maximum Free Chapter" Platform. null = ikut kebijakan Platform. */
  maxFreeChapters: number | null;
  seoTitle: string | null;
  seoDescription: string | null;
  seoH1: string | null;
  seoOgTitle: string | null;
  seoOgDescription: string | null;
  seoOgType: 'website' | 'book' | 'profile' | null;
  seoPrefix: string | null;
  seoSuffix: string | null;
  /** Template disclaimer yang dipilih Book ini (jika ada) — ditampilkan di bawah sinopsis, di atas tombol aksi. */
  disclaimerTemplate: {
    id: string;
    nama: string;
    content: string;
  } | null;
  /** Fase 7 — total dibaca (SUM view_count semua Chapter Book ini), read-only. */
  viewCount: number;
  /** Total komentar pada semua Chapter Book ini, termasuk balasan. */
  commentCount: number;
  /** Fase 7 — agregat rating Book ini (0 kalau belum ada rating). Sumbernya ikut ratingMode Platform. */
  ratingAverage: number;
  ratingCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBookPayload {
  judul: string;
  slug: string;
  sinopsis?: string;
  genreId?: string;
  /** Dipilih terpisah dari genreId (§4.5) — tidak divalidasi harus "cocok" dengan genre. */
  categoryId?: string;
  coverUrl?: string;
  bookType?: BookType;
  originalAuthor?: string;
  /** Judul karya asli — relevan kalau bookType bukan 'original'. */
  originalTitle?: string;
  /** Tautan karya asli beserta label tampilannya. */
  originalLinks?: OriginalWorkLink[];
  /** Kompatibilitas untuk klien lama. */
  originalLink?: string;
  maxFreeChapters?: number;
  /** Fase 6 — Tag bebas (nama apa adanya, find-or-create di backend). */
  tags?: string[];
  seoTitle?: string;
  seoDescription?: string;
  seoH1?: string;
  seoOgTitle?: string;
  seoOgDescription?: string;
  seoOgType?: 'website' | 'book' | 'profile';
  seoPrefix?: string;
  seoSuffix?: string;
  /** ID template disclaimer dari GET /platforms/:platformId/disclaimer-templates/active. */
  disclaimerTemplateId?: string;
}

// Catatan: `PATCH /books/:id` TIDAK menerima `slug` (kontrak backend) — slug
// hanya ditentukan saat create, jadi tidak masuk payload update.
export interface UpdateBookPayload {
  judul?: string;
  sinopsis?: string;
  genreId?: string | null;
  categoryId?: string | null;
  coverUrl?: string;
  status?: BookStatus;
  published?: boolean;
  bookType?: BookType;
  originalAuthor?: string | null;
  /** Judul karya asli — relevan kalau bookType bukan 'original'. */
  originalTitle?: string | null;
  /** Tautan karya asli beserta label tampilannya. */
  originalLinks?: OriginalWorkLink[] | null;
  /** Kompatibilitas untuk klien lama. */
  originalLink?: string | null;
  maxFreeChapters?: number | null;
  /** Fase 6 — ganti SELURUH Tag Book ini. [] menghapus semua. */
  tags?: string[];
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoH1?: string | null;
  seoOgTitle?: string | null;
  seoOgDescription?: string | null;
  seoOgType?: 'website' | 'book' | 'profile' | null;
  seoPrefix?: string | null;
  seoSuffix?: string | null;
  /** ID template disclaimer dari GET /platforms/:platformId/disclaimer-templates/active. Kirim null untuk menghapus. */
  disclaimerTemplateId?: string | null;
}

export interface Chapter {
  id: string;
  bookId: string;
  judul: string;
  konten: string | null;
  orderIndex: number;
  status: ChapterStatus;
  /** Digratiskan manual oleh penulis di luar batas chapter gratis (cuplikan). */
  isFree: boolean;
  contentVersion: number;
  publishedAt: string | null;
  /** Fase 7 — total dibaca Chapter ini, read-only. */
  viewCount: number;
  /** Total komentar Chapter ini, termasuk balasan. */
  commentCount: number;
  /** Fase 7 — rating Chapter ini (0 kalau belum ada rating). Cuma relevan kalau Platform pemiliknya ratingMode="chapter". */
  ratingAverage: number;
  ratingCount: number;
  createdAt: string;
  updatedAt: string;
  /**
   * Hanya di respons create/update: jenis elemen yang dibuang API saat menyimpan
   * (fitur Konten Chapter nonaktif, atau gambar dari luar storage Bagdja).
   */
  removedDisabledElements?: Array<'image' | 'table' | 'link' | 'external_image' | 'callout' | 'attachment' | 'interactive_block' | 'video'>;
}

export interface CreateChapterPayload {
  judul: string;
  konten?: string;
}

export interface UpdateChapterPayload {
  judul?: string;
  konten?: string;
  status?: ChapterStatus;
}

export interface ReorderChapterItem {
  id: string;
  orderIndex: number;
}

export interface ReorderChapterPayload {
  items: ReorderChapterItem[];
}

/**
 * "Rekomendasi Penulis" — kurasi manual Book yang tampil di halaman publik
 * Book milik sendiri, BEBAS dipilih dari Library manapun di Platform yang
 * sama (bukan cuma Library sendiri). Lihat `PromotionsService` bookpedia-api.
 */
export interface PromotedBookSummary {
  id: string;
  judul: string;
  slug: string;
  coverUrl: string | null;
  libraryNama: string;
}

export interface ReplacePromotionsPayload {
  promotedBookIds: string[];
}

export interface SeriesBookSummary {
  id: string;
  judul: string;
  slug: string;
  coverUrl: string | null;
  libraryNama: string;
  publishedAt: string | null;
  status: BookStatus;
}

export interface SeriesSummary {
  id: string;
  nama: string;
  bookCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SeriesDetail {
  id: string;
  nama: string;
  platformId: string;
  bookCount: number;
  books: SeriesBookSummary[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateSeriesPayload {
  nama: string;
  bookIds?: string[];
}

export interface UpdateSeriesPayload {
  nama?: string;
  bookIds?: string[];
}

export interface DisclaimerTemplate {
  id: string;
  platformId: string;
  libraryId: string | null;
  nama: string;
  content: string;
  isActive: boolean;
  isDefault?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDisclaimerTemplatePayload {
  nama: string;
  content: string;
  isActive?: boolean;
  isDefault?: boolean;
}

export interface UpdateDisclaimerTemplatePayload {
  nama?: string;
  content?: string;
  isActive?: boolean;
  isDefault?: boolean;
}

export interface DeletedResponse {
  deleted: boolean;
}

/** Monetisasi — sinkron dengan bookpedia-api `dto/studio-pricing.dto.ts`. */
export type ContentScopeType = 'library' | 'series' | 'book';
export type ContentPlan = 'monthly' | 'yearly' | 'lifetime';

export interface ContentPrice {
  id: string;
  scopeType: ContentScopeType;
  scopeId: string;
  plan: ContentPlan;
  price: number;
  currency: string;
  isActive: boolean;
  authorAmount: number;
  updatedAt: string;
}

export interface StudioMonetization {
  libraryId: string;
  platformEnabled: boolean;
  allowLibrarySubscription: boolean;
  allowSeriesSubscription: boolean;
  allowBookPurchase: boolean;
  authorSharePercentage: number | null;
  partnerReady: boolean;
  prices: ContentPrice[];
  allFreeBookIds: string[];
  /** Book tanpa chapter berbayar terbit — harga tersimpan tapi belum ditawarkan. */
  noPaidChapterBookIds: string[];
  /** Series Studio tanpa Book terbit yang punya chapter berbayar. */
  noPaidChapterSeriesIds: string[];
  libraryHasPaidChapter: boolean;
  minPrice: number;
  maxPrice: number;
}

export interface UpsertContentPricePayload {
  scopeType: ContentScopeType;
  scopeId: string;
  plan: ContentPlan;
  price: number;
}

/** Laporan monetisasi — sinkron dengan bookpedia-api `dto/report.dto.ts`. */
export type ContentOrderStatus = 'INITIALIZING' | 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'CANCELLED';

export interface ContentOrderReportItem {
  id: string;
  libraryId: string;
  libraryName: string;
  itemTitle: string;
  scopeType: ContentScopeType;
  plan: ContentPlan;
  price: number;
  authorAmount: number;
  authorSharePercentage: number;
  status: ContentOrderStatus;
  accessGranted: boolean;
  paymentRequestId: string | null;
  createdAt: string;
  paidAt: string | null;
}

export interface ContentOrderReportPage {
  data: ContentOrderReportItem[];
  total: number;
  page: number;
  limit: number;
}

export interface StudioSales {
  summary: {
    paidCount: number;
    grossAmount: number;
    authorAmount: number;
    authorAmountLast30Days: number;
    activeReaders: number;
  };
  orders: ContentOrderReportPage;
}

/** Lampiran file Chapter (konten edukasi fase 2) — file privat di storage. */
export interface ChapterAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface ChapterAttachmentDownloadUrl {
  url: string;
  expiresIn: number;
}

/** `GET /me/wallet` — ringkasan wallet personal IDR (detail di Bagdja Pay). */
export interface MyWalletDto {
  walletId: string;
  currency: string;
  balance: number;
  heldBalance: number;
  withdrawalHeldBalance: number;
  /** Halaman dompet Bagdja Pay: riwayat, top up, tarik dana. */
  walletUrl: string;
}
