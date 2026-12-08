// Rekap lembur dengan / tanpa SPL dari record absensi harian.
// Dipakai bersama oleh RekapAbsenHR (Personnel) dan RekapAbsensi (dashboard Rekap).
//
// Jam lembur tanpa SPL sudah dihitung backend per record:
//   status_lembur_spl: "tidak dengan SPL", jam_lembur_absen: 0.5

export const normalize = (val: any) =>
  (val ?? '').toString().trim().toLowerCase();

export const isTanpaSPL = (record: any) =>
  normalize(record?.status_lembur_spl) === 'tidak dengan spl';

/** Jam lembur tanpa SPL satu record (dari backend), 0 kalau bukan tanpa SPL. */
export function jamLemburTanpaSPL(record: any): number {
  if (!isTanpaSPL(record)) return 0;
  const jam = parseFloat(record?.jam_lembur_absen ?? 0);
  return isNaN(jam) || jam < 0 ? 0 : jam;
}

export interface LemburSplSummary {
  /** jam lembur hari biasa dengan SPL */
  lemburDenganSPL: number;
  /** jam lembur hari libur dengan SPL */
  lemburLiburDenganSPL: number;
  /** hari & jam lembur hari biasa tanpa SPL */
  lemburTanpaSPL: number;
  lemburTanpaSPLJam: number;
  /** hari & jam lembur hari libur tanpa SPL */
  lemburLiburTanpaSPL: number;
  lemburLiburTanpaSPLJam: number;
}

export const EMPTY_LEMBUR_SPL: LemburSplSummary = {
  lemburDenganSPL: 0,
  lemburLiburDenganSPL: 0,
  lemburTanpaSPL: 0,
  lemburTanpaSPLJam: 0,
  lemburLiburTanpaSPL: 0,
  lemburLiburTanpaSPLJam: 0,
};

export function hitungLemburSpl(
  absensiData: any[] | undefined,
): LemburSplSummary {
  const r = { ...EMPTY_LEMBUR_SPL };

  absensiData?.forEach((record: any) => {
    const statusSPL = normalize(record.status_lembur_spl);
    const jenisHari = normalize(record.jenis_hari_masuk);

    if (statusSPL === 'tidak dengan spl') {
      const jam = jamLemburTanpaSPL(record);
      // Jam 0 tidak dihitung sebagai hari lembur
      if (jam <= 0) return;
      if (jenisHari === 'libur') {
        r.lemburLiburTanpaSPL += 1;
        r.lemburLiburTanpaSPLJam += jam;
      } else {
        r.lemburTanpaSPL += 1;
        r.lemburTanpaSPLJam += jam;
      }
    } else if (statusSPL === 'dengan spl') {
      const jamLembur = parseFloat(record.jam_lembur || 0) || 0;
      const statusLembur = normalize(record.status_lembur);
      if (statusLembur === 'lembur') r.lemburDenganSPL += jamLembur;
      else if (statusLembur === 'lembur libur')
        r.lemburLiburDenganSPL += jamLembur;
    }
  });

  return r;
}
