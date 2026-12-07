import * as XLSX from 'xlsx';
import convertTimeStampToDate from '../convertDate';
import convertTimeStampToDateOnly from '../convertDateOnly';
import convertDateToTime from '../converDateToTime';
import convertTimeStampToAllSecond from '../ConverttimestametoAllSecond';

/**
 * Export Excel tiket maintenance OS2. Dipakai bersama oleh outstanding OS2
 * (TableOS), histori OS2 (History), dan tampilan read-only produksi
 * (TableOSReadOnly) supaya kolomnya selalu sama.
 */

export type ExportRow = Record<string, string | number>;

const dash = (v: unknown): string | number =>
  v === null || v === undefined || v === '' ? '-' : (v as string | number);

const fmtDateTime = (v: string | null | undefined) =>
  v ? convertTimeStampToAllSecond(v) : '-';

function secondsBetween(start?: string | null, end?: string | null): number {
  if (!start || !end) return 0;
  return Math.floor(
    (new Date(end).getTime() - new Date(start).getTime()) / 1000,
  );
}

/** 3725 → "1 jam 2 menit 5 detik". 0 / negatif → "-". */
export function formatDuration(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return '-';
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return (
    [h && `${h} jam`, m && `${m} menit`, s && `${s} detik`]
      .filter(Boolean)
      .join(' ') || '-'
  );
}

const tipeLabel = (tipe?: string | null) =>
  tipe === 'service' ? 'Service' : 'Ganti';

/** Ringkasan semua sparepart yang diganti / di-service dalam satu proses. */
function sparepartColumns(parts: any[] = []): ExportRow {
  const first = parts[0];
  return {
    'Detail Sparepart': parts.length
      ? parts
          .map(
            (p) =>
              `[${tipeLabel(p.tipe_perbaikan)}] ${dash(
                p.nama_sparepart_sebelumnya,
              )} -> ${dash(p.nama_sparepart_baru)}`,
          )
          .join('; ')
      : '-',
    'Sparepart Sebelumnya': dash(first?.nama_sparepart_sebelumnya),
    'Sparepart Baru': dash(first?.nama_sparepart_baru),
    'Lokasi Sebelumnya': dash(first?.lokasi_sparepart_sebelumnya),
    'Lokasi Baru': dash(first?.lokasi_sparepart_baru),
    'Grade Perubahan': first
      ? `${dash(first.grade_sparepart_sebelumnya)} -> ${dash(
          first.grade_sparepart_baru,
        )}`
      : '-',
    'Tanggal Ganti': first?.tgl_ganti
      ? convertTimeStampToDate(first.tgl_ganti)
      : '-',
  };
}

function ticketColumns(ticket: any): ExportRow {
  return {
    'Kode Tiket': dash(ticket.kode_ticket),
    'Tanggal Tiket': ticket.createdAt
      ? convertTimeStampToDateOnly(ticket.createdAt)
      : '-',
    'Jam Tiket': ticket.createdAt ? convertDateToTime(ticket.createdAt) : '-',
    'No Jo': dash(ticket.no_jo),
    'No SO': dash(ticket.no_so),
    'No IO': dash(ticket.no_io),
    Item: dash(ticket.nama_produk),
    Mesin: dash(ticket.mesin),
    Proses: dash(ticket.proses),
    Kendala: `${dash(ticket.kode_lkh)} - ${dash(ticket.nama_kendala)}`,
    'Jenis Kendala': dash(ticket.jenis_kendala),
    'Bagian Tiket': dash(ticket.bagian_tiket),
    Bagian: dash(ticket.bagian),
    Spek: dash(ticket.spek),
    Customer: dash(ticket.nama_customer),
    Operator: dash(ticket.operator),
    QTY: dash(ticket.qty),
    'QTY Druk': dash(ticket.qty_druk),
    'Status Tiket': dash(ticket.status_tiket),
    'Kode Analisis (Tiket)': dash(ticket.kode_analisis_mtc),
    'Nama Analisis (Tiket)': dash(ticket.nama_analisis_mtc),
    'Jenis Analisis MTC': dash(ticket.jenis_analisis_mtc),
  };
}

function prosesColumns(ticket: any, proses: any): ExportRow {
  return {
    'Bagian Mesin': dash(proses.bagian_mesin),
    Unit: dash(proses.unit),
    'Cara Perbaikan': dash(proses.cara_perbaikan),
    'Kode Analisis MTC': dash(proses.kode_analisis_mtc),
    'Nama Analisis MTC': dash(proses.nama_analisis_mtc),
    'Analisa Penyebab': dash(proses.note_mtc),
    'Detail Tindakan': dash(proses.note_tindakan),
    'Note QC': dash(proses.note_qc),
    'Skor MTC': dash(proses.skor_mtc),
    'Status Proses': dash(proses.status_proses),
    'Status QC': dash(proses.status_qc),
    'Alasan Pending': dash(proses.alasan_pending),
    'Estimasi Pengerjaan': dash(proses.estimasi_pengerjaan),
    'Tanggal MTC': dash(proses.tgl_mtc),
    'Note Request Jadwal': dash(proses.note_request_jadwal),
    ...sparepartColumns(proses.masalah_spareparts),
    'Eksekutor Nama': dash(proses.user_eksekutor?.nama),
    'QC Nama': dash(proses.user_qc?.nama),
    'Waktu Respon QC': fmtDateTime(ticket.waktu_respon_qc),
    'Waktu Mulai MTC': fmtDateTime(proses.waktu_mulai_mtc),
    'Waktu Selesai MTC': fmtDateTime(proses.waktu_selesai_mtc),
    'Waktu Selesai Total': fmtDateTime(proses.waktu_selesai),
    'Waktu Breakdown MTC': formatDuration(
      secondsBetween(ticket.waktu_respon_qc, proses.waktu_selesai_mtc),
    ),
    'Waktu Respon Total': formatDuration(
      secondsBetween(proses.waktu_selesai_mtc, proses.waktu_selesai),
    ),
    'Waktu Breakdown Total': formatDuration(
      secondsBetween(ticket.createdAt, proses.waktu_selesai),
    ),
  };
}

/** Tiket tanpa proses tetap satu baris, kolom proses diisi "-". */
function emptyProsesColumns(ticket: any): ExportRow {
  const template = prosesColumns(ticket, {});
  const empty: ExportRow = {};
  Object.keys(template).forEach((k) => (empty[k] = '-'));
  empty['QC Nama'] = dash(ticket.user_respon_qc?.nama);
  empty['Waktu Respon QC'] = fmtDateTime(ticket.waktu_respon_qc);
  return empty;
}

/** Satu baris per proses MTC, tiket terbaru di atas. */
export function buildOs2ExportRows(tickets: any[]): ExportRow[] {
  const sorted = [...tickets].sort(
    (a, b) =>
      new Date(b.createdAt ?? 0).getTime() -
      new Date(a.createdAt ?? 0).getTime(),
  );

  const rows: ExportRow[] = [];
  sorted.forEach((ticket) => {
    const prosesList: any[] = ticket.proses_mtcs ?? [];
    if (prosesList.length === 0) {
      rows.push({
        No: rows.length + 1,
        ...ticketColumns(ticket),
        ...emptyProsesColumns(ticket),
      });
      return;
    }
    prosesList.forEach((proses) =>
      rows.push({
        No: rows.length + 1,
        ...ticketColumns(ticket),
        ...prosesColumns(ticket, proses),
      }),
    );
  });
  return rows;
}

/** Kolom teks panjang dibuat lebih lebar supaya enak dibaca. */
const WIDE_COLUMNS = new Set([
  'Kendala',
  'Analisa Penyebab',
  'Detail Tindakan',
  'Detail Sparepart',
  'Note QC',
]);

export function writeOs2Excel(rows: ExportRow[], filename: string) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = Object.keys(rows[0] ?? {}).map((key) => ({
    wch: WIDE_COLUMNS.has(key) ? 45 : key === 'No' ? 6 : 20,
  }));
  XLSX.utils.book_append_sheet(wb, ws, 'Process MTC Details');
  XLSX.writeFile(wb, filename);
}

/** Nama file: <prefix>_<tgl hari ini>[_<dari>_to_<sampai>][_<mesin>]... */
export function buildOs2Filename(
  prefix: string,
  filters: {
    startDate?: string;
    endDate?: string;
    mesin?: string;
    status?: string;
    noJo?: string;
  },
) {
  const today = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  let name = `${prefix}_${today.getFullYear()}-${pad(
    today.getMonth() + 1,
  )}-${pad(today.getDate())}`;
  if (filters.startDate && filters.endDate)
    name += `_${filters.startDate.split('T')[0]}_to_${
      filters.endDate.split('T')[0]
    }`;
  if (filters.mesin) name += `_${filters.mesin}`;
  if (filters.status) name += `_${filters.status}`;
  if (filters.noJo) name += `_JO-${filters.noJo}`;
  return `${name}.xlsx`;
}
