// Helper untuk fitur checkin/checkout (lihat frontend-log-absen-checkinout.md)

export const ABSEN_INOUT_URL = `${import.meta.env.VITE_API_LINK}/hr/absensiInOut`;

export const CHECKTYPE_LABEL: Record<string, string> = {
  '0': 'Masuk',
  '1': 'Keluar',
};

export const ACTION_LABEL: Record<string, string> = {
  add: 'Tambah',
  update: 'Ubah',
  delete: 'Hapus',
};

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * checkTime / checktime_lama / checktime_baru disimpan sebagai jam WIB tapi
 * ditulis dengan akhiran Z -> tampilkan memakai jam UTC.
 */
export function formatCheckTimeUTC(val: any): string {
  if (!val) return '-';
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(
    d.getUTCHours(),
  )}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

/** createdAt di log adalah waktu sebenarnya -> tampilkan waktu lokal. */
export function formatLocalDateTime(val: any): string {
  if (!val) return '-';
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** true kalau error karena belum login / token tidak valid. */
export function isLoginError(err: any): boolean {
  const status = err?.response?.status;
  const data = err?.response?.data;
  return (
    (status === 500 && data?.msg === 'pliss login') ||
    status === 403 ||
    status === 401
  );
}

/** Pesan error dari backend (field msg, atau message untuk 403). */
export function absenErrorMsg(err: any, fallback = 'Terjadi kesalahan'): string {
  const data = err?.response?.data;
  if (isLoginError(err)) return 'Sesi login habis, silakan login ulang';
  return data?.msg || data?.message || fallback;
}
