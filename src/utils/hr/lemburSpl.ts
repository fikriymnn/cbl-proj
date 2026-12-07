// Hitung lembur dengan / tanpa SPL dari record absensi harian.
// Dipakai bersama oleh RekapAbsenHR (Personnel) dan RekapAbsensi (dashboard Rekap).

export const normalize = (val: any) =>
  (val ?? '').toString().trim().toLowerCase();

// "17:00" / "17:00:00" / "4:8:26" (tanpa leading zero) -> menit
export const timeToMinutes = (t: any): number | null => {
  if (!t || t === '0' || t === '-') return null;
  const m = t.toString().match(/(\d{1,2}):(\d{1,2})/);
  if (!m) return null;
  const jam = parseInt(m[1], 10);
  const menit = parseInt(m[2], 10);
  if (jam > 23 || menit > 59) return null;
  return jam * 60 + menit;
};

/**
 * Jam lembur tanpa SPL untuk satu record =
 * jam_keluar pegawai - shift keluar terdekat (master shift).
 * Minimal 30 menit, dibulatkan ke atas per 0.5 jam
 * (29 mnt -> 0, 30 mnt -> 0.5, 31 mnt -> 1.0, 61 mnt -> 1.5).
 */
export function hitungJamLemburTanpaSPL(record: any, masterShift: any[]) {
  const keluar = timeToMinutes(record.jam_keluar);
  if (keluar === null) return 0;

  const hari = normalize(record.hari);
  const jenisHari = normalize(record.jenis_hari_masuk);
  const findRow = (nama: string) =>
    masterShift.find((s: any) => normalize(s.hari) === nama);

  // Libur (termasuk Minggu & tanggal merah) -> baris "Libur"
  // Hari biasa -> baris sesuai hari, fallback ke "Libur" kalau tidak ketemu
  const row =
    jenisHari === 'libur'
      ? findRow('libur') || findRow(hari)
      : findRow(hari) || findRow('libur');
  if (!row) return 0;

  const shiftKeluar = [row.shift_1_keluar, row.shift_2_keluar]
    .map(timeToMinutes)
    .filter((v): v is number => v !== null);
  if (shiftKeluar.length === 0) return 0;

  // shift keluar terdekat dari jam keluar pegawai (aman lewat tengah malam)
  let bestDiff: number | null = null;
  shiftKeluar.forEach((sk) => {
    let diff = keluar - sk;
    if (diff < -720) diff += 1440;
    if (diff > 720) diff -= 1440;
    if (bestDiff === null || Math.abs(diff) < Math.abs(bestDiff)) {
      bestDiff = diff;
    }
  });

  if (bestDiff === null || bestDiff < 30) return 0;
  return Math.ceil(bestDiff / 30) * 0.5;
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
  masterShift: any[],
): LemburSplSummary {
  const r = { ...EMPTY_LEMBUR_SPL };

  absensiData?.forEach((record: any) => {
    const statusSPL = normalize(record.status_lembur_spl);
    const jenisHari = normalize(record.jenis_hari_masuk);

    if (statusSPL === 'tidak dengan spl') {
      const jam = hitungJamLemburTanpaSPL(record, masterShift);
      // Jam 0 tidak dihitung sebagai hari lembur
      if (jam <= 0) return;
      if (jenisHari === 'biasa') {
        r.lemburTanpaSPL += 1;
        r.lemburTanpaSPLJam += jam;
      } else if (jenisHari === 'libur') {
        r.lemburLiburTanpaSPL += 1;
        r.lemburLiburTanpaSPLJam += jam;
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
