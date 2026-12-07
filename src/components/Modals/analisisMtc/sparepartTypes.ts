// Tipe & helper untuk pergantian sparepart di analisis tiket OS2.

export interface MesinMtc {
  id: number;
  nama_mesin: string;
  kode_mesin?: string;
}

/** Sparepart terpasang di mesin (GET /master/sparepart). */
export interface SparepartTerpasang {
  id: number;
  kode: string;
  nama_sparepart: string;
  posisi_part: string;
  sisa_umur: number | null;
  actual_umur?: number | null;
  grade_2: string;
  jenis_part?: string;
  nama_mesin?: string;
  mesin?: { nama_mesin: string } | null;
}

/** Sparepart di stok (GET /stokSparepart). */
export interface SparepartStok {
  id: number;
  kode: string;
  part_number?: string;
  nama_sparepart: string;
  nama_mesin?: string;
  lokasi?: string;
  umur_sparepart: number | null;
  grade: string;
  stok: number;
}

export type TipePerbaikan = 'ganti' | 'service';

export interface PergantianItem {
  /** key lokal untuk React, tidak dikirim */
  key: string;
  tipe: TipePerbaikan;
  idMesin: number | null;
  terpasang: SparepartTerpasang | null;
  pengganti: SparepartStok | null;
}

let keySeq = 0;
export const newPergantianItem = (idMesin: number | null): PergantianItem => ({
  key: `sp-${Date.now()}-${keySeq++}`,
  tipe: 'ganti',
  idMesin,
  terpasang: null,
  pengganti: null,
});

export const norm = (v: unknown) =>
  String(v ?? '')
    .trim()
    .toLowerCase();

/** Validasi sebelum submit. Mengembalikan pesan error atau null. */
export function validatePergantian(items: PergantianItem[]): string | null {
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it.terpasang)
      return `Sparepart #${i + 1}: pilih sparepart yang terpasang di mesin.`;
    if (!it.pengganti)
      return `Sparepart #${i + 1}: pilih sparepart pengganti dari stok.`;
  }

  const terpasangIds = items.map((it) => it.terpasang!.id);
  const dup = terpasangIds.find((id, i) => terpasangIds.indexOf(id) !== i);
  if (dup != null) {
    const nama = items.find((it) => it.terpasang!.id === dup)!.terpasang!
      .nama_sparepart;
    return `Sparepart "${nama}" dipilih lebih dari sekali.`;
  }

  // Pemakaian stok tidak boleh melebihi jumlah stok
  const pakai = new Map<number, number>();
  items.forEach((it) =>
    pakai.set(it.pengganti!.id, (pakai.get(it.pengganti!.id) ?? 0) + 1),
  );
  for (const it of items) {
    const used = pakai.get(it.pengganti!.id) ?? 0;
    if (used > it.pengganti!.stok)
      return `Stok "${it.pengganti!.nama_sparepart}" hanya ${
        it.pengganti!.stok
      }, dipakai ${used}x.`;
  }
  return null;
}

/**
 * Body masalah_sparepart OS3 (selalu "ganti"). Bentuk lama dipertahankan:
 * id + detail sparepart terpasang & pengganti.
 */
export function toOs3SparepartPayload(items: PergantianItem[]) {
  return items.map((it) => ({
    id_ms_sparepart: it.terpasang!.id,
    detail_ms_sparepart: {
      kode: it.terpasang!.kode,
      nama_sparepart: it.terpasang!.nama_sparepart,
      nama_mesin: it.terpasang!.mesin?.nama_mesin ?? it.terpasang!.nama_mesin,
      posisi_part: it.terpasang!.posisi_part,
      sisa_umur: it.terpasang!.sisa_umur,
      grade: it.terpasang!.grade_2,
    },
    id_stok: it.pengganti!.id,
    detail_stok: {
      kode: it.pengganti!.kode,
      part_number: it.pengganti!.part_number,
      nama_sparepart: it.pengganti!.nama_sparepart,
      nama_mesin: it.pengganti!.nama_mesin,
      lokasi: it.pengganti!.lokasi,
      umur: it.pengganti!.umur_sparepart,
      grade: it.pengganti!.grade,
    },
  }));
}

/** Body analisis: dipisah per tipe sesuai API. */
export function toAnalisisPayload(items: PergantianItem[]) {
  const pick = (tipe: TipePerbaikan) =>
    items
      .filter((it) => it.tipe === tipe)
      .map((it) => ({
        id_ms_sparepart: it.terpasang!.id,
        id_stok: it.pengganti!.id,
      }));
  return { masalah_sparepart: pick('ganti'), masalah_service: pick('service') };
}
