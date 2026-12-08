import * as XLSX from 'xlsx';
import formatInteger from '../../../../utils/formaterInteger';
import {
  STATUS_LABEL,
  SummaryBreakdown,
  applyNumberFormat,
  empInfo as baseEmpInfo,
  empLabelTotals,
  fmtLabel,
  fmtTanggal,
  isoDate,
  rincianItem,
} from '../Payroll/payrollMingguanShared';

// ─── Potongan otomatis dari absensi ───────────────────────────────────────────
// Bentuk item: { label, jumlah, nilai, total }. `nilai` bisa berupa rumus
// (mis. "10000000 / 26"), bukan selalu angka.
type PotonganItem = {
  label?: string;
  jumlah: number;
  nilai: string | number;
  total: number;
};

export const POTONGAN_CATEGORIES: { key: string; label: string }[] = [
  { key: 'potonganIzin', label: 'Izin' },
  { key: 'potonganSakit', label: 'Sakit' },
  { key: 'potonganMangkir', label: 'Mangkir' },
  { key: 'potongan_terlambat', label: 'Terlambat' },
  { key: 'potonganPinjaman', label: 'Pinjaman' },
  { key: 'potongan', label: 'Lainnya' },
];

export function getPotonganBreakdown(source: any) {
  if (!source) return [];
  return POTONGAN_CATEGORIES.map(({ key, label }) => {
    const items: PotonganItem[] = Array.isArray(source[key]) ? source[key] : [];
    const total = items.reduce((sum, it) => sum + Number(it.total || 0), 0);
    return { key, label, items, total, count: items.length };
  }).filter((cat) => cat.count > 0);
}

function empInfo(emp: any) {
  const info = baseEmpInfo(emp);
  return {
    ...info,
    nik: info.nik || emp?.nik || '',
    nama: info.nama || emp?.nama_karyawan || '',
    department: info.department || emp?.department || '',
    divisi: info.divisi || emp?.divisi || '',
  };
}

const totalUpah = (emp: any) =>
  Number(emp.total_upah ?? emp.sub_total_upah ?? 0);

// ─── Ringkasan ────────────────────────────────────────────────────────────────
// Total upah / potongan / sub total memakai nilai dari backend, tidak dihitung
// ulang dari rinciannya.
export function computeBulananSummary(employees: any[]) {
  const bayaranTotals: Record<string, number> = {};
  const potonganTotals: Record<string, number> = {};
  const autoTotals: Record<string, number> = {};
  let totalUpahSum = 0;
  let tmkSum = 0;
  let totalPotonganSum = 0;
  let pengurangPenambahSum = 0;
  let subTotalSum = 0;

  employees.forEach((emp: any) => {
    const t = empLabelTotals(emp);
    Object.entries(t.bayaran).forEach(([l, v]) => {
      bayaranTotals[l] = (bayaranTotals[l] ?? 0) + v;
    });
    Object.entries(t.potongan).forEach(([l, v]) => {
      potonganTotals[l] = (potonganTotals[l] ?? 0) + v;
    });
    getPotonganBreakdown(emp).forEach((cat) => {
      autoTotals[cat.key] = (autoTotals[cat.key] ?? 0) + cat.total;
    });
    totalUpahSum += totalUpah(emp);
    tmkSum += Number(emp.tmk || 0);
    totalPotonganSum += Number(emp.total_potongan || 0);
    pengurangPenambahSum += Number(emp.pengurangan_penambahan || 0);
    subTotalSum += Number(emp.sub_total_upah || 0);
  });

  return {
    jumlahKaryawan: employees.length,
    bayaranLabels: Object.keys(bayaranTotals),
    potonganLabels: Object.keys(potonganTotals),
    autoCols: POTONGAN_CATEGORIES.filter((c) => c.key in autoTotals),
    bayaranTotals,
    potonganTotals,
    autoTotals,
    totalUpahSum,
    tmkSum,
    totalPotonganSum,
    pengurangPenambahSum,
    subTotalSum,
  };
}

export type BulananSummary = ReturnType<typeof computeBulananSummary>;

/**
 * Total periode = jumlah subtotal semua karyawan. `periode.total` dari backend
 * bisa tidak ikut berubah saat item ditambah / dihapus, jadi hanya dipakai kalau
 * detail karyawan tidak ada.
 */
export function totalPeriodeBulanan(periode: any): number {
  const detail: any[] = periode?.payroll_detail_bulanan ?? [];
  if (detail.length === 0) return Number(periode?.total || 0);
  return Math.round(
    detail.reduce((sum, emp) => sum + Number(emp.sub_total_upah || 0), 0),
  );
}

export function BulananSummaryCards({ summary }: { summary: BulananSummary }) {
  const rp = (n: number) =>
    `${n < 0 ? '− ' : ''}Rp ${formatInteger(Math.abs(Math.round(n)))}`;
  const cards = [
    {
      label: 'Jumlah Karyawan',
      value: String(summary.jumlahKaryawan),
      cls: 'border-slate-200 bg-white text-slate-700',
    },
    {
      label: 'Total Upah',
      value: rp(summary.totalUpahSum),
      cls: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    },
    {
      label: 'TMK',
      value: rp(summary.tmkSum),
      cls: 'border-sky-200 bg-sky-50 text-sky-700',
    },
    {
      label: 'Total Potongan',
      value: rp(summary.totalPotonganSum),
      cls: 'border-red-200 bg-red-50 text-red-700',
    },
    {
      label: 'Pengurangan / Penambahan',
      value: rp(summary.pengurangPenambahSum),
      cls: 'border-amber-200 bg-amber-50 text-amber-700',
    },
    {
      label: 'Total Keseluruhan',
      value: rp(summary.subTotalSum),
      cls: 'border-blue-700 bg-blue-700 text-white',
    },
  ];

  const potonganTotals: Record<string, number> = {};
  summary.autoCols.forEach((c) => {
    potonganTotals[c.label] = summary.autoTotals[c.key];
  });
  summary.potonganLabels.forEach((l) => {
    const name = fmtLabel(l);
    potonganTotals[name] =
      (potonganTotals[name] ?? 0) + summary.potonganTotals[l];
  });

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {cards.map((c) => (
          <div key={c.label} className={`rounded-xl border p-3 ${c.cls}`}>
            <div className="text-[10px] font-bold uppercase tracking-wider opacity-80">
              {c.label}
            </div>
            <div className="font-bold mt-1">{c.value}</div>
          </div>
        ))}
      </div>
      {(summary.bayaranLabels.length > 0 ||
        Object.keys(potonganTotals).length > 0) && (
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
            labels={Object.keys(potonganTotals)}
            totals={potonganTotals}
          />
        </div>
      )}
    </div>
  );
}

// ─── Export Excel ─────────────────────────────────────────────────────────────
export function exportPayrollBulananExcel(
  periode: any,
  employees: any[],
  filterInfo: string[] = [],
) {
  const s = computeBulananSummary(employees);
  const all: any[] = periode.payroll_detail_bulanan ?? [];
  const periodeText = `${fmtTanggal(periode.periode_dari)} s/d ${fmtTanggal(
    periode.periode_sampai,
  )}`;
  const wb = XLSX.utils.book_new();

  // ── Sheet 1: Ringkasan ──
  const wsRingkasan = XLSX.utils.aoa_to_sheet([
    ['RINGKASAN PAYROLL BULANAN'],
    [],
    ['Periode', periodeText],
    ['Status', STATUS_LABEL[periode.status?.toLowerCase()] ?? periode.status],
    ['Tanggal', fmtTanggal(periode.tgl_bayar)],
    ['Yang Menyetujui', all[0]?.karyawan_hr?.name ?? '-'],
    [
      'Jumlah Karyawan',
      filterInfo.length > 0
        ? `${s.jumlahKaryawan} dari ${all.length} karyawan`
        : s.jumlahKaryawan,
    ],
    ['Filter', filterInfo.length > 0 ? filterInfo.join(', ') : 'Tidak ada'],
    [],
    ['RINCIAN PENDAPATAN', 'Total (Rp)'],
    ...s.bayaranLabels.map((l) => [fmtLabel(l), s.bayaranTotals[l]]),
    [],
    ['RINCIAN POTONGAN', 'Total (Rp)'],
    ...s.autoCols.map((c) => [c.label, s.autoTotals[c.key]]),
    ...s.potonganLabels.map((l) => [fmtLabel(l), s.potonganTotals[l]]),
    [],
    ['TOTAL'],
    ['Total Upah', s.totalUpahSum],
    ['Total TMK', s.tmkSum],
    ['Total Potongan', s.totalPotonganSum],
    ['Total Pengurangan / Penambahan', s.pengurangPenambahSum],
    ['TOTAL KESELURUHAN', s.subTotalSum],
  ]);
  wsRingkasan['!cols'] = [{ wch: 34 }, { wch: 40 }];
  applyNumberFormat(wsRingkasan, 8);
  XLSX.utils.book_append_sheet(wb, wsRingkasan, 'Ringkasan');

  // ── Sheet 2: Detail per karyawan ──
  const header = [
    'No',
    'NIK',
    'Nama',
    'Jabatan',
    'Department',
    'Divisi',
    'Tipe Penggajian',
    'Tipe Karyawan',
    'Total Upah',
    'TMK',
    ...s.bayaranLabels.map(fmtLabel),
    ...s.autoCols.map((c) => `Pot. ${c.label}`),
    ...s.potonganLabels.map((l) => `Pot. ${fmtLabel(l)}`),
    'Total Potongan',
    'Pengurangan / Penambahan',
    'Catatan Pengurangan / Penambahan',
    'Sub Total',
  ];
  const rows = employees.map((emp: any, i: number) => {
    const info = empInfo(emp);
    const t = empLabelTotals(emp);
    const auto: Record<string, number> = {};
    getPotonganBreakdown(emp).forEach((c) => {
      auto[c.key] = c.total;
    });
    return [
      i + 1,
      info.nik,
      info.nama,
      info.jabatan,
      info.department,
      info.divisi,
      emp.tipe_penggajian ?? '',
      emp.tipe_karyawan ?? '',
      totalUpah(emp),
      Number(emp.tmk || 0),
      ...s.bayaranLabels.map((l) => t.bayaran[l] ?? 0),
      ...s.autoCols.map((c) => auto[c.key] ?? 0),
      ...s.potonganLabels.map((l) => t.potongan[l] ?? 0),
      Number(emp.total_potongan || 0),
      Number(emp.pengurangan_penambahan || 0),
      emp.note_pengurangan_penambahan ?? '',
      Number(emp.sub_total_upah || 0),
    ];
  });
  const totalRow = [
    '',
    '',
    'TOTAL',
    '',
    '',
    '',
    '',
    '',
    s.totalUpahSum,
    s.tmkSum,
    ...s.bayaranLabels.map((l) => s.bayaranTotals[l]),
    ...s.autoCols.map((c) => s.autoTotals[c.key]),
    ...s.potonganLabels.map((l) => s.potonganTotals[l]),
    s.totalPotonganSum,
    s.pengurangPenambahSum,
    '',
    s.subTotalSum,
  ];
  const wsDetail = XLSX.utils.aoa_to_sheet([
    [`DETAIL PAYROLL BULANAN — ${periodeText}`],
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
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Detail Payroll');

  // ── Sheet 3: Rincian item ──
  const items: any[][] = [];
  employees.forEach((emp: any) => {
    const info = empInfo(emp);
    const push = (jenis: string, komponen: string, d: any) => {
      // nilai bisa berupa rumus teks -> tampilkan apa adanya
      const nilai = Number(d.nilai);
      items.push([
        items.length + 1,
        info.nik,
        info.nama,
        info.department,
        info.divisi,
        jenis,
        komponen,
        Number(d.jumlah || 0),
        isNaN(nilai) ? String(d.nilai) : nilai,
        Number(d.total || 0),
      ]);
    };
    const detail: any[] = emp.detail_payroll ?? [];
    detail
      .filter((d) => d.tipe === 'bayaran')
      .forEach((d) => push('Pendapatan', fmtLabel(d.label), d));
    getPotonganBreakdown(emp).forEach((cat) =>
      cat.items.forEach((d) =>
        push('Potongan Absensi', d.label ? fmtLabel(d.label) : cat.label, d),
      ),
    );
    detail
      .filter((d) => d.tipe === 'potongan')
      .forEach((d) => push('Potongan', fmtLabel(d.label), d));
  });
  const wsItem = XLSX.utils.aoa_to_sheet([
    [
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
    ],
    ...items,
  ]);
  wsItem['!cols'] = [5, 14, 28, 20, 20, 18, 26, 8, 18, 14].map((wch) => ({
    wch,
  }));
  wsItem['!autofilter'] = { ref: `A1:J${items.length + 1}` };
  applyNumberFormat(wsItem, 1);
  XLSX.utils.book_append_sheet(wb, wsItem, 'Rincian Item');

  XLSX.writeFile(
    wb,
    `Payroll_Bulanan_${isoDate(periode.periode_dari)}_${isoDate(
      periode.periode_sampai,
    )}.xlsx`,
  );
}

// ─── Print slip gaji ──────────────────────────────────────────────────────────
const esc = (v: any) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[
        c
      ] as string),
  );

const num = (v: any) => formatInteger(Math.round(Number(v || 0)));

/** "2025-05-31" → "202505" (kode periode seperti di slip lama). */
const kodePeriode = (val: any) => {
  const d = new Date(val);
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** "2025-05-31" → "31/05/2025". */
const tglSlash = (val: any) => {
  const d = new Date(val);
  if (isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')}/${String(
    d.getMonth() + 1,
  ).padStart(2, '0')}/${d.getFullYear()}`;
};

/**
 * Gabungkan item slip dengan tipe, label & nilai satuan yang sama
 * (mis. 5 baris "Potongan Izin 1 × 73.076" → satu baris "5 × 73.076"),
 * supaya slip tetap muat di kartu berukuran tetap.
 */
function gabungItem(items: any[]) {
  const map = new Map<string, any>();
  items.forEach((d) => {
    const jumlah = Number(d?.jumlah) || 0;
    const total = Number(d?.total) || 0;
    let nilai = Number(d?.nilai);
    if (isNaN(nilai)) nilai = jumlah ? total / jumlah : 0;
    const key = `${d?.tipe}|${fmtLabel(d?.label)}|${Math.round(nilai)}`;
    const cur = map.get(key);
    if (cur) {
      cur.jumlah += jumlah;
      cur.total += total;
    } else {
      map.set(key, { ...d, jumlah, nilai, total });
    }
  });
  return [...map.values()];
}

/** Slip per halaman A4: 3 baris × 2 kolom. */
const SLIP_PER_HALAMAN = 6;
/** Di atas jumlah baris ini isi slip dipadatkan (rincian sebaris dengan label). */
const BATAS_BARIS_NORMAL = 6;

export function buildSlipBulananHTML(periode: any, employees: any[]): string {
  const kode = kodePeriode(periode.periode_sampai);
  const tglTtd = tglSlash(periode.periode_sampai || new Date());

  const line = (label: string, value: any, rincian = '') =>
    `<tr><td class="lbl">${esc(label)}${
      rincian ? `<small>${esc(rincian)}</small>` : ''
    }</td><td class="sep">:</td><td class="val">${num(value)}</td></tr>`;

  const card = (emp: any) => {
    const info = empInfo(emp);
    const bagian = [info.department, info.divisi].filter(Boolean).join(' - ');
    const detail = gabungItem(emp.detail_payroll ?? []);
    const penyesuaian = Number(emp.pengurangan_penambahan || 0);

    // Penambahan masuk kolom pendapatan, pengurangan masuk kolom potongan,
    // supaya JUMLAH kiri - JUMLAH kanan = TOTAL TERIMA GAJI.
    // Baris pertama selalu "Upah" (= kolom Total Upah di tabel).
    const pendapatanItems: { label: string; value: number; rincian?: string }[] =
      [
        { label: 'Upah', value: totalUpah(emp) },
        ...detail
          .filter((d) => d.tipe === 'bayaran')
          .map((d) => ({
            label: fmtLabel(d.label),
            value: Number(d.total || 0),
            rincian: rincianItem(d),
          })),
        ...(Number(emp.tmk || 0) > 0
          ? [{ label: 'TMK', value: Number(emp.tmk) }]
          : []),
        ...(penyesuaian > 0
          ? [{ label: 'Penambahan', value: penyesuaian }]
          : []),
      ];
    const pendapatan = pendapatanItems.map((it) =>
      line(it.label, it.value, it.rincian),
    );
    const potongan = [
      ...getPotonganBreakdown(emp).map((c) =>
        line(`${c.label} (${c.count}x)`, c.total),
      ),
      ...detail
        .filter((d) => d.tipe === 'potongan')
        .map((d) => line(fmtLabel(d.label), d.total, rincianItem(d))),
      ...(penyesuaian < 0 ? [line('Pengurangan', -penyesuaian)] : []),
    ];
    const jumlahPendapatan = pendapatanItems.reduce((s, it) => s + it.value, 0);
    const jumlahPotongan =
      Number(emp.total_potongan || 0) + Math.max(-penyesuaian, 0);

    const padat =
      Math.max(pendapatan.length, potongan.length) > BATAS_BARIS_NORMAL;

    return `<div class="slip${padat ? ' padat' : ''}">
      <div class="head">
        <div class="title">PT. Cahaya Berlian Lestari Offset</div>
        <table class="info">
          <tr>
            <td class="k">NIK / Nama</td><td class="c">:</td>
            <td>${esc(info.nik)} - ${esc(info.nama)}</td>
            <td class="k2">Jabatan</td><td class="c">:</td>
            <td>${esc(info.jabatan)}</td>
          </tr>
          <tr>
            <td class="k">Nama Bagian</td><td class="c">:</td>
            <td>${esc(bagian)}</td>
            <td class="k2">Periode</td><td class="c">:</td>
            <td>${esc(kode)}</td>
          </tr>
        </table>
      </div>
      <div class="cols body">
        <div>
          <div class="colhead">PENDAPATAN</div>
          <table class="items">${pendapatan.join('')}</table>
        </div>
        <div>
          <div class="colhead">POTONGAN</div>
          <table class="items">${potongan.join('')}</table>
        </div>
      </div>
      <div class="cols jumlah">
        <div><span>JUMLAH</span><span>${num(jumlahPendapatan)}</span></div>
        <div><span>JUMLAH</span><span>${num(jumlahPotongan)}</span></div>
      </div>
      <div class="cols bottom">
        <div class="terima">
          <span class="u">TOTAL TERIMA<br/>GAJI</span>
          <span class="net">${num(emp.sub_total_upah)}</span>
        </div>
        <div class="ttd">
          <div>Bandung, ${esc(tglTtd)}</div>
          <div>( YANG MENERIMA )</div>
          <div class="nama">( ${'&nbsp;'.repeat(30)} )</div>
        </div>
      </div>
    </div>`;
  };

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"/>
  <title>Slip Gaji Bulanan</title>
  <style>
    @page { size: A4 portrait; margin: 10mm 8mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Tahoma, Verdana, Arial, sans-serif; font-size: 9.5px; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .page { height: 276mm; display: flex; flex-direction: column; gap: 4mm; page-break-after: always; break-after: page; overflow: hidden; }
    .page:last-child { page-break-after: auto; break-after: auto; }
    .row { display: flex; gap: 2%; height: 89mm; flex: 0 0 89mm; }
    .slip { flex: 0 0 49%; max-width: 49%; height: 100%; display: flex; flex-direction: column; border: 1.5px solid #1a1a1a; overflow: hidden; }
    .head { border-bottom: 1px solid #bbb; padding: 2px 5px 3px; }
    .title { text-align: center; font-size: 9px; font-weight: bold; margin-bottom: 1px; }
    .info { width: 100%; border-collapse: collapse; font-size: 8.5px; }
    .info td { padding: 1px 0; vertical-align: top; }
    .info .k { width: 62px; white-space: nowrap; color: #444; }
    .info .k2 { width: 44px; padding-left: 6px; white-space: nowrap; color: #444; }
    .info .c { width: 8px; text-align: center; }
    .cols { display: flex; }
    .cols > div { flex: 1; min-width: 0; }
    .cols > div:first-child { border-right: 1px solid #bbb; }
    .body { flex: 1 1 auto; min-height: 0; overflow: hidden; }
    .colhead { text-align: center; font-size: 8px; font-weight: bold; text-decoration: underline; letter-spacing: 0.5px; padding: 2px 0; }
    .items { width: 100%; border-collapse: collapse; }
    .items td { padding: 1.5px 5px; vertical-align: top; }
    .items .lbl { width: 55%; }
    .items .sep { width: 6px; padding: 1.5px 0; }
    .items .val { text-align: right; white-space: nowrap; }
    .items small { display: block; font-size: 8px; color: #64748b; }
    .jumlah { border-top: 1.5px solid #1a1a1a; border-bottom: 1px solid #bbb; font-size: 9px; font-weight: bold; }
    .jumlah > div { display: flex; justify-content: space-between; padding: 2px 5px; }
    .bottom { flex: 0 0 auto; }
    .bottom > div { padding: 3px 5px; height: 15mm; }
    .head, .jumlah { flex: 0 0 auto; }
    .padat .items td { padding: 0.5px 5px; font-size: 8.5px; }
    .padat .items small { display: inline; margin-left: 4px; font-size: 7.5px; }
    .terima { display: flex; justify-content: space-between; align-items: flex-start; }
    .u { font-weight: bold; text-decoration: underline; font-size: 9.5px; line-height: 1.5; }
    .net { font-weight: 900; font-size: 10px; white-space: nowrap; }
    .ttd { display: flex; flex-direction: column; align-items: center; text-align: center; font-size: 8.5px; }
    .ttd .nama { margin-top: auto; }
  </style></head><body>
  ${employees
    .reduce((acc: string[], emp, i) => {
      if (i % 2 === 0) acc.push(card(emp));
      else acc[acc.length - 1] += card(emp);
      return acc;
    }, [])
    .map((pair) => `<div class="row">${pair}</div>`)
    .reduce((pages: string[], row, i) => {
      if (i % (SLIP_PER_HALAMAN / 2) === 0) pages.push(row);
      else pages[pages.length - 1] += row;
      return pages;
    }, [])
    .map((rows) => `<div class="page">${rows}</div>`)
    .join('')}
  </body></html>`;
}

export function printSlipBulanan(periode: any, employees: any[]) {
  const iframe = document.createElement('iframe');
  iframe.style.cssText =
    'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;border:none;';
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => iframe.remove(), 1000);
    }
  };
  iframe.srcdoc = buildSlipBulananHTML(periode, employees);
  document.body.appendChild(iframe);
}
