import React from 'react';
// xlsx-js-style = SheetJS + dukungan style sel (warna, bold) saat export
import * as XLSX from 'xlsx-js-style';
import formatInteger from '../../../../utils/formaterInteger';

// ─── Tipe pengajuan (lihat frontend-payroll-mingguan-per-tipe.md) ─────────────
export const TIPE_PENGGAJIAN_OPTIONS = ['mingguan', 'bulanan'] as const;
export const TIPE_KARYAWAN_OPTIONS = ['produksi', 'staff'] as const;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Label tipe periode. Data lama (tipe null) mencakup semua tipe. */
export function tipePeriodeLabel(periode: any): string {
  if (!periode?.tipe_penggajian && !periode?.tipe_karyawan) return 'Semua tipe';
  return [periode.tipe_penggajian, periode.tipe_karyawan]
    .filter(Boolean)
    .map((t: string) => capitalize(t))
    .join(' - ');
}

export function PeriodeTipeBadge({ periode }: { periode: any }) {
  if (!periode?.tipe_penggajian && !periode?.tipe_karyawan) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
        Semua tipe
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      {periode.tipe_penggajian && (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-50 text-violet-700 border border-violet-200 capitalize">
          {periode.tipe_penggajian}
        </span>
      )}
      {periode.tipe_karyawan && (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-50 text-cyan-700 border border-cyan-200 capitalize">
          {periode.tipe_karyawan}
        </span>
      )}
    </span>
  );
}

/** Pesan error dari response backend, fallback ke teks default. */
export function apiErrorMsg(err: any, fallback: string): string {
  return err?.response?.data?.msg || fallback;
}

// ─── Label komponen payroll ───────────────────────────────────────────────────
const LABEL_MAP: Record<string, string> = {
  tunjanganKopi: 'Tunjangan Kopi',
  uangHadir: 'Uang Hadir',
  uangLembur: 'Uang Lembur',
  uangMakanLembur: 'Uang Makan Lembur',
  upahHarian: 'Upah Harian',
  tunjanganKerjaMalam: 'Tunjangan Kerja Malam',
  upahHarianSakit: 'Upah Harian Sakit',
};

export function fmtLabel(raw: string): string {
  if (!raw) return '';
  if (LABEL_MAP[raw]) return LABEL_MAP[raw];
  return raw
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

// ─── Rincian item payroll untuk slip ──────────────────────────────────────────
/**
 * Teks rincian "jumlah × Rp nilai" untuk satu item detail_payroll, sama
 * seperti di detail karyawan. `nilai` bisa berupa rumus (mis. "10000000 / 26");
 * kalau bukan angka, dipakai total / jumlah. Kosong bila tidak ada jumlah.
 */
export function rincianItem(d: any): string {
  const jumlah = Number(d?.jumlah);
  if (!jumlah || isNaN(jumlah)) return '';
  let nilai = Number(d?.nilai);
  if (isNaN(nilai)) nilai = Number(d?.total || 0) / jumlah;
  return `${formatInteger(jumlah)} × Rp ${formatInteger(Math.round(nilai))}`;
}

/** Baris rincian kecil di bawah label slip (HTML), kosong bila tidak ada. */
export function rincianSlipHTML(d: any): string {
  const t = rincianItem(d);
  return t
    ? `<div style="font-size:8px;color:#64748b;font-weight:normal;">${t}</div>`
    : '';
}

/**
 * Urutan item slip: angka fix (tanpa rincian perkalian) di atas, item yang
 * punya rincian "jumlah × nilai" di bawah. Urutan asli tiap kelompok tetap.
 */
export function urutFixDulu<T>(items: T[], punyaRincian: (it: T) => boolean) {
  return [
    ...items.filter((it) => !punyaRincian(it)),
    ...items.filter((it) => punyaRincian(it)),
  ];
}

/** Item detail_payroll, angka fix dulu baru yang punya rincian. */
export const urutItemSlip = (items: any[]) =>
  urutFixDulu(items, (d) => !!rincianItem(d));

/** Info karyawan bertumpuk (NIK / Nama, Department, Jabatan, Periode) untuk slip. */
export function infoSlipHTML(rows: [string, string][]): string {
  return `<table style="width:100%;border-collapse:collapse;font-size:8.5px;">${rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:0.5px 5px;width:68px;white-space:nowrap;vertical-align:top;">${k}</td><td style="padding:0.5px 5px 0.5px 0;vertical-align:top;">: ${v}</td></tr>`,
    )
    .join('')}</table>`;
}

/**
 * Baris tabel detail export, dikelompokkan & diurutkan per divisi. Setiap
 * divisi ditutup satu baris total (jumlah semua kolom angka kecuali No).
 */
export function groupRowsPerDivisi(
  employees: any[],
  toRow: (emp: any, no: number) => any[],
  labelCol = 2,
): { rows: any[][]; subtotalIdx: number[] } {
  const divisiOf = (emp: any) => empInfo(emp).divisi || 'Tanpa Divisi';
  const groups = new Map<string, any[]>();
  [...employees]
    .sort(
      (a, b) =>
        divisiOf(a).localeCompare(divisiOf(b)) ||
        empInfo(a).nama.localeCompare(empInfo(b).nama),
    )
    .forEach((emp) => {
      const k = divisiOf(emp);
      groups.set(k, [...(groups.get(k) ?? []), emp]);
    });

  const rows: any[][] = [];
  const subtotalIdx: number[] = [];
  let no = 0;
  groups.forEach((list, divisi) => {
    const grup = list.map((emp) => toRow(emp, ++no));
    rows.push(...grup);
    const width = Math.max(...grup.map((r) => r.length));
    const sub = Array.from({ length: width }, (_, c) => {
      if (c === 0) return '';
      if (c === labelCol) return `TOTAL DIVISI ${divisi.toUpperCase()}`;
      const nums = grup.map((r) => r[c]).filter((v) => typeof v === 'number');
      return nums.length > 0 ? nums.reduce((a, v) => a + v, 0) : '';
    });
    subtotalIdx.push(rows.length);
    rows.push(sub);
  });
  return { rows, subtotalIdx };
}

// ─── Info karyawan dari payroll_detail ────────────────────────────────────────
export function empInfo(emp: any) {
  const bio = emp?.karyawan?.biodata_karyawan?.[0];
  return {
    nik: bio?.nik ?? '',
    nama: emp?.karyawan?.name ?? '',
    department: bio?.department?.nama_department ?? emp?.nama_department ?? '',
    divisi: emp?.nama_divisi ?? bio?.divisi?.nama_divisi ?? '',
    jabatan: emp?.jabatan?.nama_jabatan ?? '',
  };
}

// ─── Ringkasan total per komponen ─────────────────────────────────────────────
export interface PayrollSummary {
  bayaranLabels: string[];
  potonganLabels: string[];
  bayaranTotals: Record<string, number>;
  potonganTotals: Record<string, number>;
  totalPendapatan: number;
  totalPotongan: number;
  totalPenguranganPenambahan: number;
  totalInsentif: number;
  totalKeseluruhan: number;
  jumlahKaryawan: number;
}

export function computePayrollSummary(employees: any[]): PayrollSummary {
  const bayaranTotals: Record<string, number> = {};
  const potonganTotals: Record<string, number> = {};
  const bayaranLabels: string[] = [];
  const potonganLabels: string[] = [];
  let totalPendapatan = 0;
  let totalPotongan = 0;
  let totalPenguranganPenambahan = 0;
  let totalInsentif = 0;
  let totalKeseluruhan = 0;

  employees.forEach((emp: any) => {
    (emp.detail_payroll ?? []).forEach((d: any) => {
      const val = Number(d.total || 0);
      if (d.tipe === 'bayaran') {
        if (!(d.label in bayaranTotals)) bayaranLabels.push(d.label);
        bayaranTotals[d.label] = (bayaranTotals[d.label] ?? 0) + val;
        totalPendapatan += val;
      } else if (d.tipe === 'potongan') {
        if (!(d.label in potonganTotals)) potonganLabels.push(d.label);
        potonganTotals[d.label] = (potonganTotals[d.label] ?? 0) + val;
      }
    });
    totalPotongan += Number(emp.total_potongan || 0);
    totalPenguranganPenambahan += Number(emp.pengurangan_penambahan || 0);
    totalInsentif += Number(emp.insentif || 0);
    totalKeseluruhan += Number(emp.sub_total_upah || 0);
  });

  return {
    bayaranLabels,
    potonganLabels,
    bayaranTotals,
    potonganTotals,
    totalPendapatan,
    totalPotongan,
    totalPenguranganPenambahan,
    totalInsentif,
    totalKeseluruhan,
    jumlahKaryawan: employees.length,
  };
}

/**
 * Total periode = jumlah subtotal semua karyawan. `periode.total` dari backend
 * bisa tidak ikut berubah saat item ditambah / dihapus, jadi hanya dipakai kalau
 * detail karyawan tidak ada.
 */
export function totalPeriode(periode: any): number {
  const detail: any[] = periode?.payroll_detail ?? [];
  if (detail.length === 0) return Number(periode?.total || 0);
  return Math.round(
    detail.reduce((sum, emp) => sum + Number(emp.sub_total_upah || 0), 0),
  );
}

/** Per karyawan: total per label. */
export function empLabelTotals(emp: any) {
  const bayaran: Record<string, number> = {};
  const potongan: Record<string, number> = {};
  let totalBayaran = 0;
  (emp.detail_payroll ?? []).forEach((d: any) => {
    const val = Number(d.total || 0);
    if (d.tipe === 'bayaran') {
      bayaran[d.label] = (bayaran[d.label] ?? 0) + val;
      totalBayaran += val;
    } else if (d.tipe === 'potongan') {
      potongan[d.label] = (potongan[d.label] ?? 0) + val;
    }
  });
  return { bayaran, potongan, totalBayaran };
}

// ─── Summary cards di atas detail payroll ─────────────────────────────────────
export function PayrollSummaryCards({ summary }: { summary: PayrollSummary }) {
  const rp = (n: number) => `Rp ${formatInteger(Math.round(n))}`;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Jumlah Karyawan
          </div>
          <div className="font-bold text-slate-800 mt-1">
            {summary.jumlahKaryawan}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
            Total Pendapatan
          </div>
          <div className="font-bold text-emerald-700 mt-1">
            {rp(summary.totalPendapatan)}
          </div>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50 p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-red-500">
            Total Potongan
          </div>
          <div className="font-bold text-red-700 mt-1">
            {rp(summary.totalPotongan)}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-600">
            Pengurangan / Penambahan
          </div>
          <div className="font-bold text-amber-700 mt-1">
            {summary.totalPenguranganPenambahan < 0 ? '− ' : ''}
            {rp(Math.abs(summary.totalPenguranganPenambahan))}
          </div>
        </div>
        <div className="rounded-xl border border-blue-700 bg-blue-700 p-3 text-white col-span-2 md:col-span-1">
          <div className="text-[10px] font-bold uppercase tracking-wider opacity-80">
            Total Keseluruhan
          </div>
          <div className="font-bold text-lg leading-tight mt-0.5">
            {rp(summary.totalKeseluruhan)}
          </div>
        </div>
      </div>

      {(summary.bayaranLabels.length > 0 ||
        summary.potonganLabels.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <SummaryBreakdown
            title="Rincian Pendapatan"
            color="emerald"
            labels={summary.bayaranLabels}
            totals={summary.bayaranTotals}
          />
          <SummaryBreakdown
            title="Rincian Potongan"
            color="red"
            labels={summary.potonganLabels}
            totals={summary.potonganTotals}
          />
        </div>
      )}
    </div>
  );
}

export function SummaryBreakdown({
  title,
  color,
  labels,
  totals,
}: {
  title: string;
  color: 'emerald' | 'red';
  labels: string[];
  totals: Record<string, number>;
}) {
  const head =
    color === 'emerald'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : 'bg-red-50 text-red-800 border-red-200';
  const val = color === 'emerald' ? 'text-emerald-700' : 'text-red-600';
  return (
    <div className={`rounded-xl border overflow-hidden ${head}`}>
      <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider">
        {title}
      </div>
      {labels.length === 0 ? (
        <div className="bg-white px-3 py-2 text-xs text-slate-400 italic">
          Tidak ada data
        </div>
      ) : (
        <div className="bg-white grid grid-cols-1 sm:grid-cols-2 gap-x-4 px-3 py-1.5">
          {labels.map((l) => (
            <div
              key={l}
              className="flex items-center justify-between py-1 text-xs border-b border-slate-100 last:border-b-0"
            >
              <span className="text-slate-600 truncate">{fmtLabel(l)}</span>
              <span className={`font-semibold whitespace-nowrap ml-3 ${val}`}>
                Rp {formatInteger(Math.round(totals[l] ?? 0))}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Zoom in / out tabel ──────────────────────────────────────────────────────
export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 1.5;
export const ZOOM_STEP = 0.1;

export function ZoomControls({
  zoom,
  setZoom,
}: {
  zoom: number;
  setZoom: (z: number) => void;
}) {
  const clamp = (z: number) =>
    Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 10) / 10));
  const btn =
    'w-8 h-8 flex items-center justify-center text-base font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent transition';
  return (
    <div className="inline-flex items-center border border-slate-200 rounded-xl bg-white overflow-hidden">
      <button
        type="button"
        title="Perkecil"
        onClick={() => setZoom(clamp(zoom - ZOOM_STEP))}
        disabled={zoom <= ZOOM_MIN}
        className={btn}
      >
        −
      </button>
      <button
        type="button"
        title="Kembali ke 100%"
        onClick={() => setZoom(1)}
        className="px-2 h-8 text-xs font-semibold text-slate-600 hover:bg-slate-100 border-x border-slate-200 min-w-[52px]"
      >
        {Math.round(zoom * 100)}%
      </button>
      <button
        type="button"
        title="Perbesar"
        onClick={() => setZoom(clamp(zoom + ZOOM_STEP))}
        disabled={zoom >= ZOOM_MAX}
        className={btn}
      >
        +
      </button>
    </div>
  );
}

// ─── Export Excel detail payroll satu periode ─────────────────────────────────
export const fmtTanggal = (val: any): string => {
  if (!val) return '';
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

export const isoDate = (val: any): string => {
  const d = new Date(val);
  if (isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
};

export const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  rejected: 'Ditolak',
  'incoming approved': 'Menunggu Approval',
  'incoming pay': 'Siap Bayar',
  done: 'Selesai',
};

/** Set format angka ribuan untuk sel numerik di range kolom tertentu. */
/** Tebalkan & beri warna latar seluruh kolom pada baris tertentu (index 0-based). */
export function highlightRows(
  ws: XLSX.WorkSheet,
  rowIdxs: number[],
  rgb: string,
) {
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
  const border = { style: 'thin', color: { rgb: '94A3B8' } };
  rowIdxs.forEach((r) => {
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr] ?? (ws[addr] = { t: 's', v: '' });
      cell.s = {
        ...(cell.s || {}),
        font: { bold: true },
        fill: { patternType: 'solid', fgColor: { rgb } },
        border: { top: border, bottom: border },
        ...(cell.z ? { numFmt: cell.z } : {}),
      };
    }
  });
}

export function applyNumberFormat(ws: XLSX.WorkSheet, fromRow: number) {
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
  for (let r = fromRow; r <= range.e.r; r++) {
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (cell && cell.t === 'n')
        cell.z = Number.isInteger(cell.v) ? '#,##0' : '#,##0.##';
    }
  }
}

/**
 * Export payroll satu periode ke Excel. 3 sheet:
 * - Ringkasan: info periode + total per komponen + total keseluruhan
 * - Detail Payroll: 1 baris per karyawan, kolom per komponen (seperti tabel)
 * - Rincian Item: 1 baris per item pendapatan/potongan
 */
export function exportPayrollPeriodeExcel(
  periode: any,
  employees: any[],
  filterInfo: string[] = [],
) {
  const summary = computePayrollSummary(employees);
  const wb = XLSX.utils.book_new();
  const totalSemua = (periode.payroll_detail ?? []).length;

  // ── Sheet 1: Ringkasan ──
  const ringkasan: any[][] = [
    ['RINGKASAN PAYROLL MINGGUAN'],
    [],
    [
      'Periode',
      `${fmtTanggal(periode.periode_dari)} s/d ${fmtTanggal(
        periode.periode_sampai,
      )}`,
    ],
    ['Tipe', tipePeriodeLabel(periode)],
    ['Status', STATUS_LABEL[periode.status?.toLowerCase()] ?? periode.status],
    ['Tanggal Dibuat', fmtTanggal(periode.tgl_bayar)],
    ['Yang Menyetujui', periode.payroll_detail?.[0]?.karyawan_hr?.name ?? '-'],
    [
      'Jumlah Karyawan',
      filterInfo.length > 0
        ? `${summary.jumlahKaryawan} dari ${totalSemua} karyawan`
        : summary.jumlahKaryawan,
    ],
    ['Filter', filterInfo.length > 0 ? filterInfo.join(', ') : 'Tidak ada'],
    [],
    ['RINCIAN PENDAPATAN', 'Total (Rp)'],
    ...summary.bayaranLabels.map((l) => [
      fmtLabel(l),
      summary.bayaranTotals[l] ?? 0,
    ]),
    ['Total Pendapatan', summary.totalPendapatan],
    [],
    ['RINCIAN POTONGAN', 'Total (Rp)'],
    ...summary.potonganLabels.map((l) => [
      fmtLabel(l),
      summary.potonganTotals[l] ?? 0,
    ]),
    ['Total Potongan', summary.totalPotongan],
    [],
    ['TOTAL'],
    ['Total Pendapatan', summary.totalPendapatan],
    ['Total Potongan', summary.totalPotongan],
    ['Total Pengurangan / Penambahan', summary.totalPenguranganPenambahan],
    ['Total Insentif', summary.totalInsentif],
    ['TOTAL KESELURUHAN', summary.totalKeseluruhan],
  ];
  const wsRingkasan = XLSX.utils.aoa_to_sheet(ringkasan);
  wsRingkasan['!cols'] = [{ wch: 34 }, { wch: 40 }];
  applyNumberFormat(wsRingkasan, 10);
  XLSX.utils.book_append_sheet(wb, wsRingkasan, 'Ringkasan');

  // ── Sheet 2: Detail Payroll (matriks) ──
  const header = [
    'No',
    'NIK',
    'Nama',
    'Jabatan',
    'Department',
    'Divisi',
    'Tipe Penggajian',
    'Tipe Karyawan',
    ...summary.bayaranLabels.map(fmtLabel),
    'Total Pendapatan',
    ...summary.potonganLabels.map((l) => `Pot. ${fmtLabel(l)}`),
    'Total Potongan',
    'Pengurangan / Penambahan',
    'Catatan Pengurangan / Penambahan',
    'Insentif',
    'Sub Total',
  ];
  const { rows, subtotalIdx } = groupRowsPerDivisi(
    employees,
    (emp: any, no: number) => {
      const info = empInfo(emp);
      const t = empLabelTotals(emp);
      return [
        no,
        info.nik,
        info.nama,
        info.jabatan,
        info.department,
        info.divisi,
        emp.tipe_penggajian ?? '',
        emp.tipe_karyawan ?? '',
        ...summary.bayaranLabels.map((l) => t.bayaran[l] ?? 0),
        t.totalBayaran,
        ...summary.potonganLabels.map((l) => t.potongan[l] ?? 0),
        Number(emp.total_potongan || 0),
        Number(emp.pengurangan_penambahan || 0),
        emp.note_pengurangan_penambahan ?? '',
        Number(emp.insentif || 0),
        Number(emp.sub_total_upah || 0),
      ];
    },
  );
  const totalRow = [
    '',
    '',
    'TOTAL',
    '',
    '',
    '',
    '',
    '',
    ...summary.bayaranLabels.map((l) => summary.bayaranTotals[l] ?? 0),
    summary.totalPendapatan,
    ...summary.potonganLabels.map((l) => summary.potonganTotals[l] ?? 0),
    summary.totalPotongan,
    summary.totalPenguranganPenambahan,
    '',
    summary.totalInsentif,
    summary.totalKeseluruhan,
  ];
  const detailTitle = [
    `DETAIL PAYROLL MINGGUAN — ${fmtTanggal(
      periode.periode_dari,
    )} s/d ${fmtTanggal(periode.periode_sampai)} (${tipePeriodeLabel(
      periode,
    )})`,
  ];
  const wsDetail = XLSX.utils.aoa_to_sheet([
    detailTitle,
    [],
    header,
    ...rows,
    totalRow,
  ]);
  wsDetail['!cols'] = header.map((h, i) => ({
    wch: i === 0 ? 5 : i === 2 ? 28 : Math.max(14, h.length + 2),
  }));
  wsDetail['!autofilter'] = {
    ref: XLSX.utils.encode_range({
      s: { r: 2, c: 0 },
      e: { r: 2 + rows.length, c: header.length - 1 },
    }),
  };
  applyNumberFormat(wsDetail, 3);
  // Highlight baris total per divisi & total keseluruhan (baris data mulai di row 3)
  highlightRows(
    wsDetail,
    subtotalIdx.map((i) => 3 + i),
    'DBEAFE',
  );
  highlightRows(wsDetail, [3 + rows.length], 'FDE68A');
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Detail Payroll');

  // ── Sheet 3: Rincian Item ──
  const itemHeader = [
    'No',
    'NIK',
    'Nama',
    'Department',
    'Divisi',
    'Jenis',
    'Komponen',
    'Jumlah',
    'Nilai (Rp)',
    'Total (Rp)',
  ];
  const itemRows: any[][] = [];
  employees.forEach((emp: any) => {
    const info = empInfo(emp);
    const items = [...(emp.detail_payroll ?? [])].sort((a: any, b: any) =>
      a.tipe === b.tipe ? 0 : a.tipe === 'bayaran' ? -1 : 1,
    );
    items.forEach((d: any) => {
      itemRows.push([
        itemRows.length + 1,
        info.nik,
        info.nama,
        info.department,
        info.divisi,
        d.tipe === 'bayaran' ? 'Pendapatan' : 'Potongan',
        fmtLabel(d.label),
        Number(d.jumlah || 0),
        Number(d.nilai || 0),
        Number(d.total || 0),
      ]);
    });
  });
  const wsItem = XLSX.utils.aoa_to_sheet([itemHeader, ...itemRows]);
  wsItem['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 28 },
    { wch: 20 },
    { wch: 20 },
    { wch: 12 },
    { wch: 26 },
    { wch: 8 },
    { wch: 14 },
    { wch: 14 },
  ];
  wsItem['!autofilter'] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: itemRows.length, c: itemHeader.length - 1 },
    }),
  };
  applyNumberFormat(wsItem, 1);
  XLSX.utils.book_append_sheet(wb, wsItem, 'Rincian Item');

  const tipeSuffix =
    periode.tipe_penggajian || periode.tipe_karyawan
      ? `_${[periode.tipe_penggajian, periode.tipe_karyawan]
          .filter(Boolean)
          .join('-')}`
      : '';
  XLSX.writeFile(
    wb,
    `Payroll_Mingguan_${isoDate(periode.periode_dari)}_${isoDate(
      periode.periode_sampai,
    )}${tipeSuffix}.xlsx`,
  );
}
