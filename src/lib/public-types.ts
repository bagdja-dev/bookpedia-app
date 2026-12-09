import type { PublicInteractiveBlock } from '@/lib/interactive-blocks';
/**
 * Kontrak endpoint PUBLIK `bookpedia-api` (prefix `/public/`) — lihat
 * plan/bookpedia/execution-plan.md Fase 2. JANGAN diubah sepihak dari sisi
 * reader; kontrak ini disepakati bersama backend (dikerjakan paralel).
 *
 * Dipisah dari `lib/types.ts` (kontrak authenticated Studio) karena bentuk
 * DTO publik beda — sudah termasuk relasi `library`/`chapters` yang di-embed,
 * bukan foreign key mentah.
 */
import type { BookStatus, BookType, OriginalWorkLink } from './types';

/** Fase 7 — grain rating: "book" = satu rating per Book, "chapter" = rating terpisah tiap Chapter (diagregasi ke Book saat ditampilkan). */
export type RatingMode = 'book' | 'chapter';

/** Kontrak `GET /public/genres` — daftar genre resmi dari database (bukan lagi hardcode frontend). */
export interface GenreDto {
  id: string;
  nama: string;
  slug: string;
}

/**
 * Kontrak `GET /public/platforms/:platformSlug/categories` (§4.5, 11 Sep
 * 2026) — satu level di atas Genre, many-to-many (`genres` adalah anggota
 * Category ini). Dipakai Studio (kelompokkan dropdown Genre) & Reader
 * (filter katalog tambahan di atas filter Genre).
 */
export interface CategoryDto {
  id: string;
  nama: string;
  slug: string;
  genres: GenreDto[];
}

export interface CatalogHomeSectionDto {
  key: string;
  /** Slug halaman "Lihat semua" — /list/{slug}. */
  slug: string;
  type?: 'top' | 'new_updated';
  title: string;
  layout: 'grid' | 'slider';
  page: number;
  pageSize: number;
  total: number;
  lazyLoad?: boolean;
  items: BookCatalogDto[];
}

/** Halaman list (section homepage) — `GET /public/platforms/:slug/lists/:listSlug`. */
export interface ListPageDto {
  section: {
    id: string | null;
    /** Slug sekarang — bila beda dari URL, redirect permanen. */
    slug: string;
    title: string;
    description: string | null;
    layout: 'grid' | 'slider';
    seoH1: string | null;
    seoTitle: string | null;
    seoDescription: string | null;
    seoOgTitle: string | null;
    seoOgDescription: string | null;
    seoOgType: 'website' | 'book' | 'profile' | null;
    seoPrefix: string | null;
    seoSuffix: string | null;
    seoOgImageUrl: string | null;
  };
  items: BookCatalogDto[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface CatalogHomeResponse {
  sections: CatalogHomeSectionDto[];
}

/** Bentuk ringkas Category yang di-embed di Book (§4.5) — tanpa nested `genres`. */
export interface CategorySummaryDto {
  id: string;
  platformId: string;
  nama: string;
  slug: string;
}

/**
 * Fase 6 — Tag bebas (folksonomi), beda dari Genre/Category yang kurasi.
 * Dipakai sebagai item autocomplete (`GET /public/platforms/:slug/tags`)
 * DAN sebagai field nested `tags` di response Book.
 */
export interface TagDto {
  id: string;
  platformId: string;
  nama: string;
  slug: string;
}

export interface PlatformColors {
  bg: string;
  surface: string;
  foreground: string;
  muted: string;
  border: string;
  terracotta: string;
  terracottaForeground: string;
  mustard: string;
  olive: string;
  // Warna spesifik per bagian — opsional, kosong = ikut palet umum di atas.
  headerBg?: string;
  headerText?: string;
  headerBorder?: string;
  cardBg?: string;
  cardBorder?: string;
  cardTitle?: string;
  cardText?: string;
  cardChipBg?: string;
  footerBg?: string;
  footerText?: string;
  buttonBg?: string;
  buttonText?: string;
  statusOngoing?: string;
  statusCompleted?: string;
  statusDraft?: string;
  ratingStar?: string;
  readingBg?: string;
  readingText?: string;
}

/**
 * Kontrak `GET /public/platforms/:platformSlug` (Fase 4, §4.1/§4.2, 11 Sep
 * 2026 — menggantikan `GET /public/config` global lama yang sudah dihapus
 * backend). Semua field PUNYA fallback di sisi frontend (lihat
 * `getPlatformConfig()`) — jangan anggap request ini selalu sukses.
 *
 * Rename dari kontrak lama: `title`->`nama`, `logo`->`logoUrl`,
 * `favicon`->`faviconUrl`. Field baru `rendererKey` — belum dipakai
 * (hardwire selalu render `(reader)/` untuk sekarang), tapi dibaca supaya
 * titik keputusan renderer per-Platform (overview.md §9.2) sudah ada tanpa
 * re-arsitektur nanti.
 */
/** SEO Fase 2 — kontrak `GET /public/platforms/:slug/sitemap-entries`, dipakai `src/app/sitemap.ts`. Chapter individual disertakan sejak revisi 17 Sep 2026 (seo-plan.md §6.2 dibuka ulang). */
export interface SitemapEntriesDto {
  books: { slug: string; updatedAt: string }[];
  libraries: { slug: string; updatedAt: string }[];
  /** `isFree` false = Chapter perlu login → sitemap memakai URL preview share. */
  chapters: { bookSlug: string; orderIndex: number; updatedAt: string; isFree: boolean }[];
  /** Halaman list (section homepage aktif) — /list/{slug}. Opsional untuk API versi lama. */
  lists?: { slug: string; updatedAt: string }[];
}

/** Key font kurasi teks bacaan — sama dengan `READING_FONT_FAMILIES` di API. */
export type ReadingFontFamily =
  | 'source-serif-4'
  | 'merriweather'
  | 'lora'
  | 'literata'
  | 'noto-serif'
  | 'georgia'
  | 'pt-serif'
  | 'crimson-pro'
  | 'eb-garamond'
  | 'libre-baskerville'
  | 'inter'
  | 'nunito'
  | 'noto-sans'
  | 'roboto'
  | 'open-sans'
  | 'plus-jakarta-sans'
  | 'atkinson-hyperlegible';

export interface ReadingTypography {
  fontFamily: ReadingFontFamily;
  /** px */
  fontSize: number;
  lineHeight: number;
  /** em */
  paragraphSpacing: number;
  /** em, 0 = tanpa indentasi */
  firstLineIndent: number;
}

export interface PlatformAdSlotSettings {
  enabled: boolean;
  script: string;
}

export interface PlatformAdSlots {
  borderColor: string;
  homepage: PlatformAdSlotSettings;
  bookDetail: PlatformAdSlotSettings;
  chapterReader: PlatformAdSlotSettings;
}

export type DonationLocation = 'home' | 'book_detail' | 'chapter_end' | 'footer' | 'reader_menu';

export interface PublicDonationOption {
  id: string;
  title: string;
  description: string;
  imageUrl?: string;
  type: 'fixed' | 'custom';
  amount?: number;
  multiple?: number;
  isPopular: boolean;
}

export interface PublicDonationSettings {
  title: string;
  description: string;
  disclaimer?: string;
  buttonLabel: string;
  locations: DonationLocation[];
  options: PublicDonationOption[];
}

export interface PlatformProfileDto {
  nama: string;
  slug: string;
  tagline: string | null;
  motto: string | null;
  seoSiteTitleSuffix: string | null;
  logoUrl: string | null;
  /** URL favicon browser tab — terpisah dari `logoUrl` (dipakai di header). */
  faviconUrl: string | null;
  /** Suara toast notifikasi in-app; null = pakai nada default sintesis client-side (lihat RealtimeProvider). */
  notificationSoundUrl: string | null;
  colors: PlatformColors;
  lockStudio: boolean;
  /** `both` = auto save + tombol Simpan tampil bersamaan. */
  studioEditMode: 'auto' | 'manual' | 'both';
  rendererKey: string;
  adSlots: PlatformAdSlots;
  donation: PublicDonationSettings | null;
  /** Fase 5 (SEO) — jumlah Chapter pertama tiap Book yang bisa dibaca tanpa login. 0 = SEMUA Chapter gratis (bukan "nol Chapter gratis"). */
  maxFreeChapters: number;
  /** Tampilkan badge status cerita (draft/ongoing/completed) di halaman publik. */
  showBookStatus: boolean;
  /** Fase 6 — batas jumlah Tag yang boleh dilekatkan ke satu Book. */
  maxTagsPerBook: number;
  /** Verifikasi Google Search Console ("HTML file" method), dibalas dinamis oleh middleware.ts. */
  searchConsoleVerificationFilename: string | null;
  searchConsoleVerificationContent: string | null;
  /** Link listing app Android ini di Google Play Store; null = jangan tampilkan tautan unduh. */
  playStoreUrl: string | null;
  /** Google AdSense publisher ID used for per-platform site ownership verification. */
  adsensePublisherId: string | null;
  /** Fase 7 — nyala/mati fitur rating Book/Chapter. false = sembunyikan seluruh UI rating. */
  enableRating: boolean;
  /** Fase 7 — grain rating saat ini: "book" = widget di detail Book, "chapter" = widget di halaman baca Chapter. */
  ratingMode: RatingMode;
  /** Fase 8 — nyala/mati tombol Like di ChapterEngagementBar. */
  enableLike: boolean;
  /** Fase 8 — nyala/mati tombol Comment (mock) di ChapterEngagementBar. */
  enableComment: boolean;
  /** Fase 8 — nyala/mati tombol Share di ChapterEngagementBar. Kalau enableLike, enableComment, DAN enableShare ketiganya false, seluruh bar disembunyikan. */
  enableShare: boolean;
  /** Perlindungan konten — blok klik kanan + salin/potong di isi Chapter. */
  blockContentCopy: boolean;
  /** Konten Chapter — gambar diizinkan di isi Chapter (diatur admin, default false). */
  enableChapterImage: boolean;
  /** Konten Chapter — tabel diizinkan di isi Chapter (default false). */
  enableChapterTable: boolean;
  /** Konten Chapter — tautan diizinkan di isi Chapter (default false). */
  enableChapterLink: boolean;
  /** Konten Chapter fase 2 — template bab, navigasi bagian, callout berlabel, referensi. */
  enableChapterStructure: boolean;
  /** Konten Chapter fase 2 — lampiran file unduhan (privat). */
  enableChapterAttachment: boolean;
  /** Konten Chapter fase 3 — blok interaktif, Workbook, Tugas Pembaca. */
  enableInteractiveBlock: boolean;
  /** Penulis boleh menggratiskan chapter tertentu di luar batas (cuplikan). OFF = hanya maxFreeChapters. */
  allowManualFreeChapter: boolean;
  /** Konten Chapter fase 4 — video unggahan (privat) & embed YouTube. */
  enableChapterVideo: boolean;
  /** Monetisasi Platform aktif. false → menu Penjualan Studio disembunyikan (URL tetap bisa dibuka). */
  monetizationEnabled: boolean;
  /** Template anatomi bab efektif Platform. */
  chapterTemplate: ChapterTemplateSection[];
  /** Perlindungan konten — atribusi (potongan + tautan sumber) saat isi Chapter disalin. */
  copyAttributionEnabled: boolean;
  /** Panjang maksimal potongan yang tersalin saat atribusi aktif. */
  copyAttributionMaxChars: number;
  /** Share Chapter — panjang maksimal potongan paragraf di halaman preview. */
  chapterPreviewMaxChars: number;
  seoDefaultH1: string | null;
  seoDefaultTitle: string | null;
  seoDefaultDescription: string | null;
  seoDefaultOgTitle: string | null;
  seoDefaultOgDescription: string | null;
  seoDefaultOgType: 'website' | 'book' | 'profile' | null;
  seoPrefix: string | null;
  seoSuffix: string | null;
  aboutContent: string | null;
  termsAndConditions: string | null;
  /** Halaman Kebijakan Privasi (/privacy-policy) — URL-nya dipakai di Google Play Store. */
  privacyPolicy: string | null;
  /** Halaman Kontak (/contact) — null = baris tidak ditampilkan. */
  contactPhone: string | null;
  contactWhatsapp: string | null;
  contactEmail: string | null;
  /** Tipografi teks bacaan (selalu lengkap dari API; fallback default). */
  readingTypography: ReadingTypography;
}

export interface BookCatalogDto {
  id: string;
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
  /** Nama Chapter published terakhir berdasarkan orderIndex. */
  latestChapterTitle: string | null;
  bookType: BookType;
  /** Nama penulis asli — relevan kalau `bookType` bukan 'original'. */
  originalAuthor: string | null;
  library: {
    nama: string;
    slug: string;
  };
  /** Fase 7 — total dibaca (SUM view_count semua Chapter Book ini). */
  viewCount: number;
  /** Fase 7 — agregat rating Book ini (0 kalau belum ada rating). Sumbernya ikut ratingMode Platform. */
  ratingAverage: number;
  /** Fase 7 — jumlah rating yang membentuk ratingAverage di atas. */
  ratingCount: number;
  /** Fase 8 (susulan) — total Like (SUM like_count semua Chapter Book ini). */
  likeCount: number;
  /** Jumlah reader unik yang pernah menyimpan progress baca pada Book ini. */
  uniqueReaderCount: number;
  /** Jumlah komentar sungguhan pada semua Chapter published Book ini. */
  commentCount: number;
}

export interface CatalogResponse {
  items: BookCatalogDto[];
  total: number;
  page: number;
  limit: number;
}

export interface MyCollectionItemBookDto {
  id: string;
  judul: string;
  slug: string;
  sinopsis: string | null;
  genre: GenreDto | null;
  category: CategorySummaryDto | null;
  tags: TagDto[];
  series: { id: string; nama: string } | null;
  coverUrl: string | null;
  status: BookStatus;
  latestChapterTitle: string | null;
  bookType: BookType;
  originalAuthor: string | null;
  library: { nama: string; slug: string };
  viewCount: number;
  ratingAverage: number;
  ratingCount: number;
  likeCount: number;
  uniqueReaderCount: number;
  commentCount: number;
}

export interface MyCollectionItemDto {
  id: string;
  collectionId: string;
  bookId: string;
  notifyOnAuthorUpdate: boolean;
  note: string | null;
  status: 'saved' | 'want_to_read' | 'reading' | 'finished';
  addedAt: string;
  book: MyCollectionItemBookDto | null;
}

export interface MyCollectionDto {
  id: string;
  user_id?: string;
  name: string;
  description?: string | null;
  is_public?: boolean;
  created_at?: string;
  updated_at?: string;
}

/** Grup slider "Rekomendasi Penulis"/"Cerita Serupa"/"Cerita Lainnya" di halaman detail Book (SEO) — lihat `PublicService.getSimilarBooks`. */
export interface SimilarBooksResponse {
  promoted: BookCatalogDto[];
  related: BookCatalogDto[];
  others: BookCatalogDto[];
}

export interface OriginalAuthorProfileDto {
  nama: string;
  books: BookCatalogDto[];
}

export interface LibraryProfileDto {
  id: string;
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
  books: BookCatalogDto[];
  /** Book diturunkan karena monetisasi dimatikan — hanya pembeli yang bisa melihat. */
  unavailableBookCount?: number;
}

export interface BookChapterSummary {
  id: string;
  judul: string;
  orderIndex: number;
  publishedAt: string | null;
  /** Fase 5 (SEO) — true kalau Chapter ini bisa dibaca tanpa login. */
  isFree: boolean;
  /** Fase 7 — rating Chapter ini (0 kalau belum ada rating). Cuma relevan/ditampilkan kalau platform.ratingMode="chapter". */
  ratingAverage: number;
  ratingCount: number;
  /** Susulan 17 Sep 2026 — total dibaca Chapter ini. */
  viewCount: number;
  /** Susulan 17 Sep 2026 — jumlah komentar Chapter ini (termasuk balasan). */
  commentCount: number;
}

export interface SeriesPublicDetailDto {
  id: string;
  nama: string;
  books: BookCatalogDto[];
  /** Book diturunkan karena monetisasi dimatikan — hanya pembeli yang bisa melihat. */
  unavailableBookCount?: number;
}

/** `GET /public/platforms/:slug/me/{series|libraries}/:id/books`. */
export interface AccessibleBookDto extends BookCatalogDto {
  /** Diturunkan dari katalog karena monetisasi dimatikan; tetap bisa dibaca pembeli. */
  hiddenFromCatalog: boolean;
}

export interface MyAccessibleBooksDto {
  books: AccessibleBookDto[];
}

export interface BookDetailDto {
  id: string;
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
    isDefault?: boolean;
    libraryId?: string | null;
  } | null;

  library: {
    /** Susulan Inbox/DM, 16 Sep 2026 — dipakai tombol "Kirim Pesan ke Penulis" (POST /messages/direct/libraries/:libraryId). */
    id: string;
    nama: string;
    slug: string;
    coverUrl: string | null;
    /** Susulan "Author/Library card", 16 Sep 2026 — agregat milik Library ini (bukan per-Book). */
    totalBooks: number;
    totalViews: number;
    totalComments: number;
  };
  chapters: BookChapterSummary[];
  /** Fase 7 — total dibaca (SUM view_count semua Chapter Book ini). */
  viewCount: number;
  /** Fase 7 — agregat rating Book ini (0 kalau belum ada rating). Sumbernya ikut ratingMode Platform. */
  ratingAverage: number;
  ratingCount: number;
  /** Fase 8 — total Like (SUM like_count semua Chapter Book ini). */
  likeCount: number;
  /** Jumlah reader unik yang pernah menyimpan progress baca pada Book ini. */
  uniqueReaderCount: number;
  /** Jumlah komentar sungguhan pada semua Chapter published Book ini. */
  commentCount: number;
}

/**
 * Susulan Inbox/DM & halaman Profile User, 16 Sep 2026 — `GET
 * public/platforms/:slug/users/:userId`. Murni display statistik, TANPA
 * nama/avatar (bookpedia-api sengaja tidak punya tabel `users` lokal —
 * nama/avatar dibawa dari konteks klik di frontend, lihat overview.md §15.3)
 * dan TANPA Followers (tidak ada konsepnya di Bookpedia sama sekali).
 */
export interface UserProfileStatsDto {
  worksCount: number;
  librarySlug: string | null;
  readingList: BookCatalogDto[];
}

/**
 * Preview share 1 Chapter (`GET .../chapters/:n/preview`) — paragraf pertama saja sebagai
 * teks polos, bisa diambil tanpa login. Dipakai halaman /book/{slug}/chapter/{n}/preview
 * dan metadata SEO halaman Chapter.
 */
export interface ChapterPreviewDto {
  id: string;
  judul: string;
  orderIndex: number;
  publishedAt: string | null;
  book: { id: string; judul: string; slug: string; coverUrl: string | null };
  excerpt: string;
  isFree: boolean;
}

export interface ChapterReadDto {
  id: string;
  judul: string;
  konten: string;
  orderIndex: number;
  publishedAt: string | null;
  book: {
    // `id` ditambahkan backend di Fase 3 — dibutuhkan reader untuk memanggil
    // `PUT /reading-progress` (butuh `bookId`). Backend mungkin belum kirim
    // field ini saat kode ini ditulis; tetap dideklarasikan sesuai kontrak.
    id: string;
    judul: string;
    slug: string;
    /** SEO Fase 1 — dipakai og:image halaman Chapter. */
    coverUrl: string | null;
  };
  prevOrderIndex: number | null;
  nextOrderIndex: number | null;
  /** Fase 5 (SEO) — true kalau Chapter ini bisa dibaca tanpa login. */
  isFree: boolean;
  /** Fase 7 — rating Chapter ini (0 kalau belum ada rating). Cuma relevan/ditampilkan kalau platform.ratingMode="chapter". */
  ratingAverage: number;
  ratingCount: number;
  /** Fase 8 — total Like Chapter ini. Status like user login sendiri diambil terpisah dari GET /likes/chapter/:chapterId. */
  likeCount: number;
  /** Total komentar Chapter ini, termasuk balasan. */
  commentCount: number;
  /** Konten edukasi fase 2 — referensi Chapter (kosong bila tidak ada; opsional untuk API lama). */
  references?: ChapterReference[];
  /** Konten edukasi fase 3 — blok interaktif aktif (render di `div[data-block-id]`). */
  blocks?: PublicInteractiveBlock[];
  /** Konten edukasi fase 4 — URL putar sementara per `data-video-id`. */
  videos?: Record<string, { url: string; posterUrl: string | null; expiresIn: number }>;
}

/** Monetisasi pembaca — sinkron dengan bookpedia-api `monetization/dto/purchase.dto.ts`. */
export type ContentScopeTypeDto = 'library' | 'series' | 'book';
export type ContentPlanDto = 'monthly' | 'yearly' | 'lifetime';
export type ContentOrderStatusDto = 'INITIALIZING' | 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'CANCELLED';

export interface ContentOfferDto {
  scopeType: ContentScopeTypeDto;
  scopeId: string;
  scopeTitle: string;
  plan: ContentPlanDto;
  price: number;
  currency: string;
}

/** Respons GET …/books/:slug/offers dan …/series/:id/offers (bentuk sama, lihat SeriesOffersResponseDto API). */
export interface BookOffersDto {
  monetized: boolean;
  isOwner: boolean;
  access: { scopeType: ContentScopeTypeDto; expiresAt: string | null } | null;
  offers: ContentOfferDto[];
}

export type SeriesOffersDto = BookOffersDto;

export interface PurchaseStatusDto {
  status: ContentOrderStatusDto;
  accessGranted: boolean;
  scopeType: ContentScopeTypeDto;
  scopeId: string;
  itemTitle: string;
  continuePath: string | null;
}

export interface MyPurchasesDto {
  entitlements: Array<{
    scopeType: ContentScopeTypeDto;
    scopeId: string;
    scopeTitle: string;
    expiresAt: string | null;
    active: boolean;
    path: string | null;
  }>;
  orders: Array<{
    id: string;
    itemTitle: string;
    price: number;
    status: ContentOrderStatusDto;
    createdAt: string;
    paidAt: string | null;
  }>;
}

/** Satu bagian template anatomi bab (Pengaturan Platform → Konten Chapter). */
export interface ChapterTemplateSection {
  title: string;
  hint: string;
}

/** Referensi/sumber Chapter (konten edukasi fase 2). */
export interface ChapterReference {
  id: string;
  orderIndex: number;
  title: string;
  author: string | null;
  publisher: string | null;
  year: number | null;
  url: string | null;
  doi: string | null;
  pages: string | null;
}
