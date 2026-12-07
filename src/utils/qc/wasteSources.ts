// Sumber data report waste QC (nilai `temuan` dari /reportWaste & /reportWasteByJo).
// Dipakai bersama oleh Rekap Waste QC, export Excel-nya, dan panel waste di
// monitoring JO, supaya label & warna setiap sumber selalu sama.

export interface TemuanSource {
  key: string;
  label: string;
  /** warna identitas sumber (palet kategorikal tervalidasi, urutan tetap) */
  color: string;
}

export const TEMUAN_SOURCES: TemuanSource[] = [
  { key: 'sortir_RS', label: 'Sortir RS', color: '#257de0' },
  { key: 'sampling_rabut', label: 'Sampling Rabut', color: '#f47230' },
  { key: 'ampar_lem', label: 'Ampar Lem', color: '#00b894' },
  { key: 'periode_lem', label: 'Inspeksi Lem', color: '#f2a600' },
  { key: 'helper', label: 'Temuan Helper', color: '#ee7fac' },
];

/** Proses produksi pada `defectsByKategori`. */
export const PROSES_LIST = [
  'POTONG',
  'CETAK',
  'COATING',
  'POND',
  'LEM',
  'LIPAT',
] as const;

const FALLBACK_COLOR = '#94a3b8';
const SOURCE_MAP = new Map(TEMUAN_SOURCES.map((s) => [s.key, s]));

const titleCase = (key: string) =>
  key
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

/** Label sumber; key yang belum dikenal tetap tampil (title case). */
export const temuanLabel = (key?: string | null) =>
  key ? SOURCE_MAP.get(key)?.label ?? titleCase(key) : '-';

export const temuanColor = (key?: string | null) =>
  (key && SOURCE_MAP.get(key)?.color) || FALLBACK_COLOR;

/**
 * Daftar section untuk satu objek `defectsByKategori[proses].data`:
 * semua sumber yang dikenal (urutan tetap), lalu key lain yang belum dikenal
 * supaya data baru dari backend tidak hilang dari tampilan.
 */
export function temuanSectionsOf(data?: Record<string, any> | null) {
  const extra = Object.keys(data || {})
    .filter((k) => !SOURCE_MAP.has(k))
    .map((k) => ({ key: k, label: titleCase(k), color: FALLBACK_COLOR }));
  return [...TEMUAN_SOURCES, ...extra];
}

/** Total defect dari list `[{ inspektor, wastes: [{ total_defect }] }]`. */
export const sumWastes = (entries: any[] | undefined) =>
  (entries || []).reduce(
    (acc, e) =>
      acc +
      (e?.wastes || []).reduce(
        (a: number, w: any) => a + (Number(w?.total_defect) || 0),
        0,
      ),
    0,
  );

/** Total defect per sumber dari daftar JO (`dataWasteByJo`). */
export function sumDefectPerSumber(joList: any[] | undefined) {
  const totals = new Map<string, number>();
  (joList || []).forEach((jo) =>
    Object.values(jo?.defectsByKategori || {}).forEach((kat: any) =>
      Object.entries(kat?.data || {}).forEach(([key, entries]) =>
        totals.set(key, (totals.get(key) ?? 0) + sumWastes(entries as any[])),
      ),
    ),
  );
  return temuanSectionsOf(Object.fromEntries(totals)).map((s) => ({
    ...s,
    total: totals.get(s.key) ?? 0,
  }));
}
