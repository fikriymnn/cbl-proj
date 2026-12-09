import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import Select from 'react-select';
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Loading from '../../Loading';

// ─── Types & Constants ────────────────────────────────────────────────────────

const API = import.meta.env.VITE_API_LINK;
const ENDPOINT = '/gudangRM/tambahBahanPemakaian';

type RekapField = 'pcs' | 'druk' | 'lp';

const FIELD_OPTIONS: { value: RekapField; label: string }[] = [
  { value: 'lp', label: 'LP' },
  { value: 'druk', label: 'Druk' },
  { value: 'pcs', label: 'Pcs' },
];

const TOTAL_KEY: Record<RekapField, string> = {
  pcs: 'total_qty_pcs',
  druk: 'total_qty_druk',
  lp: 'total_qty_lp',
};

const DEFECT_QTY_KEY: Record<RekapField, string> = {
  pcs: 'qty_pcs',
  druk: 'qty_druk',
  lp: 'qty_lp',
};

// Status "done" tidak ada di endpoint rekap
const STATUS_OPTIONS = [
  { value: '', label: 'Semua (tanpa reject)' },
  ...[
    'request qc',
    'approve qc',
    'approve gudang',
    'reject qc',
    'reject gudang',
  ].map((s) => ({ value: s, label: s })),
];

const STATUS_TIKET_OPTIONS = [
  { value: '', label: 'Semua' },
  { value: 'incoming', label: 'Incoming' },
  { value: 'history', label: 'History' },
];

// Palet kategorikal (urutan tetap, sudah divalidasi CVD). Warna mengikuti
// defect, dari peringkatnya di rekap keseluruhan.
const SERIES_COLORS = [
  '#257de0',
  '#f47230',
  '#00b894',
  '#f2a600',
  '#ee7fac',
  '#008a17',
];
const OTHER_COLOR = '#a3a3a3';
const PRIMARY_COLOR = '#257de0';
const TOP_STACK = 5; // defect teratas di grafik per bulan, sisanya "Lainnya"
const TOP_PARETO = 10;

const BULAN = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const customSelectStyles = {
  control: (base: any) => ({
    ...base,
    minHeight: '38px',
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
    '&:hover': { borderColor: '#60a5fa' },
  }),
  menu: (base: any) => ({ ...base, zIndex: 9999 }),
  menuPortal: (base: any) => ({ ...base, zIndex: 9999 }),
};

interface Filters {
  monthStart: string; // YYYY-MM
  monthEnd: string; // YYYY-MM
  status: { value: string; label: string };
  statusTiket: { value: string; label: string };
  search: string;
  qc: { start: string; end: string };
  gudang: { start: string; end: string };
}

interface RekapDefect {
  id_kode_produksi: number | null;
  kode: string;
  deskripsi: string;
  qty_druk: number;
  qty_lp: number;
  qty_pcs: number;
  persen: number;
}

interface RekapBulan {
  bulan: string;
  jumlah_data: number;
  total_qty_druk: number;
  total_qty_lp: number;
  total_qty_pcs: number;
  persen_dari_field: string;
  rekap_defect: RekapDefect[];
}

type GrandTotal = Omit<RekapBulan, 'bulan'>;

// ─── Helpers ──────────────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');

function monthStr(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

function lastDayOfMonth(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${pad(new Date(y, m, 0).getDate())}`;
}

function buildDefaultFilters(): Filters {
  const now = new Date();
  return {
    // default 3 bulan terakhir (termasuk bulan ini)
    monthStart: monthStr(new Date(now.getFullYear(), now.getMonth() - 2, 1)),
    monthEnd: monthStr(now),
    status: STATUS_OPTIONS[0],
    statusTiket: STATUS_TIKET_OPTIONS[0],
    search: '',
    qc: { start: '', end: '' },
    gudang: { start: '', end: '' },
  };
}

function fmtBulan(ym: string, short = false) {
  const [y, m] = ym.split('-').map(Number);
  const nama = BULAN[m - 1] ?? ym;
  return `${short ? nama.slice(0, 3) : nama} ${y}`;
}

function fmtQty(val: number | null | undefined) {
  if (val == null) return '-';
  return Number(val).toLocaleString('id-ID');
}

function fmtPersen(val: number | null | undefined) {
  return `${Number(val ?? 0).toLocaleString('id-ID', {
    maximumFractionDigits: 2,
  })}%`;
}

function fmtCompact(val: number) {
  return Number(val).toLocaleString('id-ID', {
    notation: 'compact',
    maximumFractionDigits: 1,
  });
}

function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const defectKey = (d: RekapDefect) =>
  d.id_kode_produksi != null
    ? `id:${d.id_kode_produksi}`
    : `k:${d.kode}|${d.deskripsi}`;

function errMessage(err: any) {
  return err?.response?.data?.message || err?.message || 'Gagal memuat data';
}

// Parameter filter yang sama untuk rekap & GET biasa
function buildParams(f: Filters) {
  const params: Record<string, any> = {
    start_date: `${f.monthStart}-01`,
    end_date: lastDayOfMonth(f.monthEnd),
    status: f.status.value || undefined,
    status_tiket: f.statusTiket.value || undefined,
    search: f.search.trim() || undefined,
  };
  if (f.qc.start) params.start_tgl_qc = f.qc.start;
  if (f.qc.end) params.end_tgl_qc = f.qc.end;
  if (f.gudang.start) params.start_tgl_gudang = f.gudang.start;
  if (f.gudang.end) params.end_tgl_gudang = f.gudang.end;
  return params;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatTile({
  label,
  value,
  sub,
  highlight,
}: {
  label: string;
  value: string;
  sub?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        highlight
          ? 'border-violet-600 bg-violet-600 text-white'
          : 'border-gray-200 bg-white text-gray-800'
      }`}
    >
      <p
        className={`text-[11px] font-bold uppercase tracking-wider ${
          highlight ? 'text-violet-100' : 'text-gray-500'
        }`}
      >
        {label}
      </p>
      <p className="text-2xl font-bold mt-1 leading-tight">{value}</p>
      {sub && (
        <p
          className={`text-[11px] mt-1 ${
            highlight ? 'text-violet-100' : 'text-gray-500'
          }`}
        >
          {sub}
        </p>
      )}
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
  className = '',
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-white rounded-lg shadow-md border border-gray-200 p-4 ${className}`}
    >
      <h4 className="text-sm font-bold text-gray-800">{title}</h4>
      {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
      <div className="mt-3">{children}</div>
    </div>
  );
}

function ChartTooltip({ active, payload, label, render }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-lg px-3 py-2 text-xs text-gray-700 min-w-[160px]">
      {render(payload, label)}
    </div>
  );
}

function TooltipRow({
  color,
  label,
  value,
  bold,
}: {
  color?: string;
  label: string;
  value: string;
  bold?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-0.5">
      <span className="flex items-center gap-1.5">
        {color && (
          <span
            className="w-2.5 h-2.5 rounded-sm flex-shrink-0"
            style={{ backgroundColor: color }}
          />
        )}
        {label}
      </span>
      <span className={bold ? 'font-bold text-gray-900' : 'font-semibold'}>
        {value}
      </span>
    </div>
  );
}

// Tabel rekap defect dengan bar persen (pareto)
function RekapDefectTable({
  defects,
  fieldLabel,
  colorOf,
}: {
  defects: RekapDefect[];
  fieldLabel: string;
  colorOf: (d: RekapDefect) => string;
}) {
  if (defects.length === 0) {
    return (
      <p className="text-xs text-gray-500 text-center py-6">Tidak ada defect</p>
    );
  }
  const maxPersen = Math.max(...defects.map((d) => d.persen || 0), 1);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs min-w-[640px]">
        <thead>
          <tr className="text-left font-semibold text-gray-600 border-b">
            <th className="p-2 w-8">#</th>
            <th className="p-2">Kode</th>
            <th className="p-2">Deskripsi</th>
            <th className="p-2 text-right">LP</th>
            <th className="p-2 text-right">Druk</th>
            <th className="p-2 text-right">Pcs</th>
            <th className="p-2 w-56">% dari {fieldLabel}</th>
          </tr>
        </thead>
        <tbody>
          {defects.map((d, i) => (
            <tr key={defectKey(d)} className="border-b last:border-0">
              <td className="p-2 text-gray-500">{i + 1}</td>
              <td className="p-2 font-bold text-gray-800 whitespace-nowrap">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm flex-shrink-0"
                    style={{ backgroundColor: colorOf(d) }}
                  />
                  {d.kode || '-'}
                </span>
              </td>
              <td className="p-2 text-gray-700">{d.deskripsi || '-'}</td>
              <td className="p-2 text-right">{fmtQty(d.qty_lp)}</td>
              <td className="p-2 text-right">{fmtQty(d.qty_druk)}</td>
              <td className="p-2 text-right font-semibold text-gray-900">
                {fmtQty(d.qty_pcs)}
              </td>
              <td className="p-2">
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${((d.persen || 0) / maxPersen) * 100}%`,
                        backgroundColor: PRIMARY_COLOR,
                      }}
                    />
                  </div>
                  <span className="w-14 text-right font-semibold text-gray-800">
                    {fmtPersen(d.persen)}
                  </span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Daftar data tambah bahan satu bulan (diambil saat dibutuhkan)
function DetailBulan({
  bulan,
  filters,
  onOpenDetail,
}: {
  bulan: string;
  filters: Filters;
  onOpenDetail: (id: number) => void;
}) {
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const params = buildParams(filters);
    params.start_date = `${bulan}-01`;
    params.end_date = lastDayOfMonth(bulan);
    axios
      .get(`${API}${ENDPOINT}`, { params, withCredentials: true })
      .then((res) => {
        if (cancelled) return;
        let list: any[] = Array.isArray(res.data?.data) ? res.data.data : [];
        // Rekap tidak menghitung reject kalau status kosong, samakan di sini
        if (!filters.status.value) {
          list = list.filter((r) => !r.status?.startsWith('reject'));
        }
        setRows(list);
      })
      .catch((err) => !cancelled && setError(errMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [bulan, filters]);

  if (error) {
    return <p className="text-xs text-red-600 text-center py-4">{error}</p>;
  }
  if (rows == null) {
    return (
      <p className="text-xs text-gray-500 text-center py-4">Memuat data...</p>
    );
  }
  if (rows.length === 0) {
    return (
      <p className="text-xs text-gray-500 text-center py-4">Tidak ada data</p>
    );
  }

  return (
    <div className="overflow-x-auto max-h-80 overflow-y-auto border border-gray-200 rounded-lg">
      <table className="w-full text-xs min-w-[760px]">
        <thead className="bg-gray-50 sticky top-0">
          <tr className="text-left font-semibold text-gray-600">
            <th className="p-2">No</th>
            <th className="p-2">No JO</th>
            <th className="p-2">Kertas</th>
            <th className="p-2 text-right">LP</th>
            <th className="p-2 text-right">Druk</th>
            <th className="p-2 text-right">Pcs</th>
            <th className="p-2">Status</th>
            <th className="p-2">Tgl Request</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className="border-t hover:bg-violet-50">
              <td className="p-2 text-gray-500">{i + 1}</td>
              <td className="p-2">
                <span
                  onClick={() => onOpenDetail(r.id)}
                  className="text-violet-600 hover:text-violet-800 hover:underline font-bold cursor-pointer whitespace-nowrap"
                >
                  {r.no_jo || '-'}
                </span>
              </td>
              <td className="p-2 max-w-[200px]">{r.nama_kertas || '-'}</td>
              <td className="p-2 text-right">
                {fmtQty(r.qty_tambah_bahan_lp)}
              </td>
              <td className="p-2 text-right">
                {fmtQty(r.qty_tambah_bahan_druk)}
              </td>
              <td
                className="p-2 text-right font-semibold"
                title={
                  r.isi_mounting
                    ? `Isi mounting: ${r.isi_mounting}`
                    : 'JO belum punya mounting terpilih'
                }
              >
                {r.isi_mounting ? fmtQty(r.qty_pcs) : '-'}
              </td>
              <td className="p-2 capitalize whitespace-nowrap">
                {r.status || '-'}
              </td>
              <td className="p-2 whitespace-nowrap">
                {fmtDateTime(r.tgl_request)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

function RekapTambahBahan({
  onOpenDetail,
}: {
  onOpenDetail: (id: number) => void;
}) {
  const [draft, setDraft] = useState<Filters>(buildDefaultFilters);
  const [applied, setApplied] = useState<Filters>(draft);
  const [field, setField] = useState<RekapField>('pcs');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [months, setMonths] = useState<RekapBulan[]>([]);
  const [grand, setGrand] = useState<GrandTotal | null>(null);

  const [openMonths, setOpenMonths] = useState<Set<string>>(new Set());
  const [detailMonths, setDetailMonths] = useState<Set<string>>(new Set());

  const fetchRekap = useCallback(async () => {
    try {
      setIsLoading(true);
      setError('');
      const res = await axios.get(`${API}${ENDPOINT}/rekap`, {
        params: {
          ...buildParams(applied),
          sort_rekap_field: field,
          detail: false,
        },
        withCredentials: true,
      });
      setMonths(Array.isArray(res.data?.data) ? res.data.data : []);
      setGrand(res.data?.grand_total ?? null);
    } catch (err) {
      console.error(err);
      setError(errMessage(err));
      setMonths([]);
      setGrand(null);
    } finally {
      setIsLoading(false);
    }
  }, [applied, field]);

  useEffect(() => {
    fetchRekap();
  }, [fetchRekap]);

  // Filter baru → tutup detail per bulan (datanya bisa berubah)
  useEffect(() => {
    setDetailMonths(new Set());
  }, [applied]);

  const fieldLabel =
    FIELD_OPTIONS.find((o) => o.value === field)?.label ?? 'Pcs';
  const totalKey = TOTAL_KEY[field];
  const qtyKey = DEFECT_QTY_KEY[field];

  // Warna per defect mengikuti peringkat di rekap keseluruhan
  const topDefects = useMemo(
    () => (grand?.rekap_defect ?? []).slice(0, TOP_STACK),
    [grand],
  );
  const colorMap = useMemo(() => {
    const m = new Map<string, string>();
    topDefects.forEach((d, i) => m.set(defectKey(d), SERIES_COLORS[i]));
    return m;
  }, [topDefects]);
  const colorOf = useCallback(
    (d: RekapDefect) => colorMap.get(defectKey(d)) ?? OTHER_COLOR,
    [colorMap],
  );
  const hasOther = (grand?.rekap_defect.length ?? 0) > TOP_STACK;

  // Grafik 1: total per bulan
  const trendData = useMemo(
    () =>
      months.map((m) => ({
        bulan: fmtBulan(m.bulan, true),
        value: Number((m as any)[totalKey] ?? 0),
        raw: m,
      })),
    [months, totalKey],
  );

  // Grafik 2: komposisi defect per bulan (top 5 + Lainnya)
  const stackData = useMemo(
    () =>
      months.map((m) => {
        const row: Record<string, any> = { bulan: fmtBulan(m.bulan, true) };
        let other = 0;
        m.rekap_defect.forEach((d) => {
          const k = defectKey(d);
          const v = Number((d as any)[qtyKey] ?? 0);
          if (colorMap.has(k)) row[k] = (row[k] ?? 0) + v;
          else other += v;
        });
        if (hasOther) row.__other = other;
        return row;
      }),
    [months, qtyKey, colorMap, hasOther],
  );

  // Grafik 3: pareto defect keseluruhan
  const paretoData = useMemo(
    () =>
      (grand?.rekap_defect ?? []).slice(0, TOP_PARETO).map((d) => ({
        name: d.kode || '-',
        deskripsi: d.deskripsi,
        value: Number((d as any)[qtyKey] ?? 0),
        persen: d.persen,
      })),
    [grand, qtyKey],
  );

  const toggle = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    key: string,
  ) =>
    setter((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });

  const handleApply = () => {
    if (draft.monthStart && draft.monthEnd && draft.monthStart > draft.monthEnd)
      return;
    setApplied(draft);
  };
  const handleReset = () => {
    const f = buildDefaultFilters();
    setDraft(f);
    setApplied(f);
    setField('pcs');
  };

  const inputCls =
    'w-full rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 sm:py-2.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-violet-400 transition-all';
  const invalidRange =
    !!draft.monthStart && !!draft.monthEnd && draft.monthStart > draft.monthEnd;
  const activeAdvanced = [draft.qc, draft.gudang].filter(
    (r) => r.start || r.end,
  ).length;
  const top1 = grand?.rekap_defect[0];
  const periodeLabel =
    applied.monthStart === applied.monthEnd
      ? fmtBulan(applied.monthStart)
      : `${fmtBulan(applied.monthStart)} – ${fmtBulan(applied.monthEnd)}`;

  const axisTick = { fontSize: 11, fill: '#6b7280' };

  return (
    <>
      {isLoading && <Loading />}

      {/* ── Filter ── */}
      <div className="bg-white rounded-lg shadow-md border border-gray-200 overflow-hidden mb-4">
        <div className="p-3 sm:p-4 md:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-4">
            <div className="flex flex-col gap-2">
              <label className="text-xs sm:text-sm text-gray-600 font-medium">
                Bulan Dari:
              </label>
              <input
                type="month"
                value={draft.monthStart}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, monthStart: e.target.value }))
                }
                className={inputCls}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs sm:text-sm text-gray-600 font-medium">
                Bulan Sampai:
              </label>
              <input
                type="month"
                value={draft.monthEnd}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, monthEnd: e.target.value }))
                }
                className={inputCls}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs sm:text-sm text-gray-600 font-medium">
                Status:
              </label>
              <Select
                options={STATUS_OPTIONS}
                value={draft.status}
                onChange={(sel: any) =>
                  setDraft((p) => ({ ...p, status: sel ?? STATUS_OPTIONS[0] }))
                }
                styles={customSelectStyles}
                className="text-xs sm:text-sm"
                menuPortalTarget={document.body}
                menuPosition="fixed"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs sm:text-sm text-gray-600 font-medium">
                Status Tiket:
              </label>
              <Select
                options={STATUS_TIKET_OPTIONS}
                value={draft.statusTiket}
                onChange={(sel: any) =>
                  setDraft((p) => ({
                    ...p,
                    statusTiket: sel ?? STATUS_TIKET_OPTIONS[0],
                  }))
                }
                styles={customSelectStyles}
                className="text-xs sm:text-sm"
                menuPortalTarget={document.body}
                menuPosition="fixed"
              />
            </div>
            <div className="flex flex-col gap-2 sm:col-span-2 lg:col-span-4">
              <label className="text-xs sm:text-sm text-gray-600 font-medium">
                Cari:
              </label>
              <input
                type="text"
                value={draft.search}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, search: e.target.value }))
                }
                onKeyDown={(e) => e.key === 'Enter' && handleApply()}
                placeholder="No JO atau nama kertas..."
                className={inputCls}
              />
            </div>
          </div>

          {invalidRange && (
            <p className="text-xs text-red-600 mb-3">
              Bulan awal tidak boleh setelah bulan akhir.
            </p>
          )}

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-xs sm:text-sm text-violet-600 hover:text-violet-800 font-medium mb-3"
          >
            {showAdvanced ? '▾' : '▸'} Filter tanggal lainnya
            {activeAdvanced > 0 && ` (${activeAdvanced} aktif)`}
          </button>
          {showAdvanced && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-4">
              {(
                [
                  ['qc', 'Tgl QC'],
                  ['gudang', 'Tgl Gudang'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="flex flex-col gap-2">
                  <label className="text-xs sm:text-sm text-gray-600 font-medium">
                    {label}:
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={draft[key].start}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          [key]: { ...p[key], start: e.target.value },
                        }))
                      }
                      className={inputCls}
                    />
                    <span className="text-gray-400 text-xs">s/d</span>
                    <input
                      type="date"
                      value={draft[key].end}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          [key]: { ...p[key], end: e.target.value },
                        }))
                      }
                      className={inputCls}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-3 items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm text-gray-600 font-medium">
                Urutkan & hitung persen dari:
              </span>
              <div className="inline-flex rounded-lg border border-violet-200 overflow-hidden">
                {FIELD_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => setField(o.value)}
                    className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                      field === o.value
                        ? 'bg-violet-600 text-white'
                        : 'bg-white text-violet-700 hover:bg-violet-50'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleReset}
                className="w-full sm:w-auto bg-red-500 hover:bg-red-600 transition-all rounded-lg px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-white"
              >
                Reset Filter
              </button>
              <button
                onClick={handleApply}
                disabled={invalidRange}
                className="w-full sm:w-auto bg-violet-600 hover:bg-violet-700 disabled:opacity-50 transition-all rounded-lg px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-white"
              >
                Terapkan Filter
              </button>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
          {error}
        </div>
      )}

      {grand && (
        <>
          {/* ── Ringkasan ── */}
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
            <h3 className="text-base font-bold text-gray-800">
              Rekap {periodeLabel}
            </h3>
            <p className="text-[11px] text-gray-500">
              Pcs = qty druk × isi mounting terpilih. JO yang belum punya
              mounting terpilih dihitung 0 pcs.
            </p>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <StatTile
              label="Total Pcs"
              value={fmtQty(grand.total_qty_pcs)}
              sub="Dari defect tambah bahan"
              highlight
            />
            <StatTile
              label="Jumlah Data"
              value={fmtQty(grand.jumlah_data)}
              sub={`${months.length} bulan`}
            />
            <StatTile
              label="Total LP / Druk"
              value={fmtQty(grand.total_qty_lp)}
              sub={`Druk: ${fmtQty(grand.total_qty_druk)}`}
            />
            <StatTile
              label="Defect Terbanyak"
              value={top1?.kode || '-'}
              sub={
                top1
                  ? `${top1.deskripsi} · ${fmtPersen(
                      top1.persen,
                    )} dari ${fieldLabel.toLowerCase()}`
                  : 'Tidak ada defect'
              }
            />
          </div>

          {/* ── Grafik ── */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4">
            <ChartCard
              title={`Total ${fieldLabel} per Bulan`}
              subtitle="Jumlah qty defect tambah bahan pemakaian"
            >
              <ResponsiveContainer width="100%" height={280}>
                <BarChart
                  data={trendData}
                  margin={{ top: 20, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="#e5e7eb"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="bulan"
                    tick={axisTick}
                    axisLine={{ stroke: '#d1d5db' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={axisTick}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={fmtCompact}
                    width={48}
                  />
                  <Tooltip
                    cursor={{ fill: '#f3f4f6' }}
                    content={
                      <ChartTooltip
                        render={(p: any[], label: string) => {
                          const m: RekapBulan = p[0].payload.raw;
                          return (
                            <>
                              <p className="font-bold text-gray-900 mb-1">
                                {label}
                              </p>
                              <TooltipRow
                                label="Jumlah data"
                                value={fmtQty(m.jumlah_data)}
                              />
                              <TooltipRow
                                label="LP"
                                value={fmtQty(m.total_qty_lp)}
                                bold={field === 'lp'}
                              />
                              <TooltipRow
                                label="Druk"
                                value={fmtQty(m.total_qty_druk)}
                                bold={field === 'druk'}
                              />
                              <TooltipRow
                                label="Pcs"
                                value={fmtQty(m.total_qty_pcs)}
                                bold={field === 'pcs'}
                              />
                            </>
                          );
                        }}
                      />
                    }
                  />
                  <Bar
                    dataKey="value"
                    fill={PRIMARY_COLOR}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={56}
                  >
                    <LabelList
                      dataKey="value"
                      position="top"
                      formatter={(v: number) => fmtCompact(v)}
                      style={{ fontSize: 11, fill: '#374151', fontWeight: 600 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Komposisi Defect per Bulan"
              subtitle={`${TOP_STACK} defect teratas keseluruhan (${fieldLabel.toLowerCase()})${
                hasOther ? ', sisanya digabung "Lainnya"' : ''
              }`}
            >
              <ResponsiveContainer width="100%" height={280}>
                <BarChart
                  data={stackData}
                  margin={{ top: 20, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="#e5e7eb"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="bulan"
                    tick={axisTick}
                    axisLine={{ stroke: '#d1d5db' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={axisTick}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={fmtCompact}
                    width={48}
                  />
                  <Tooltip
                    cursor={{ fill: '#f3f4f6' }}
                    content={
                      <ChartTooltip
                        render={(p: any[], label: string) => {
                          const total = p.reduce(
                            (s, x) => s + Number(x.value || 0),
                            0,
                          );
                          return (
                            <>
                              <p className="font-bold text-gray-900 mb-1">
                                {label}
                              </p>
                              {[...p].reverse().map((x) => (
                                <TooltipRow
                                  key={x.dataKey}
                                  color={x.color}
                                  label={x.name}
                                  value={fmtQty(x.value)}
                                />
                              ))}
                              <div className="border-t mt-1 pt-1">
                                <TooltipRow
                                  label={`Total ${fieldLabel.toLowerCase()}`}
                                  value={fmtQty(total)}
                                  bold
                                />
                              </div>
                            </>
                          );
                        }}
                      />
                    }
                  />
                  <Legend
                    iconType="square"
                    iconSize={10}
                    wrapperStyle={{ fontSize: 11, color: '#374151' }}
                  />
                  {topDefects.map((d, i) => (
                    <Bar
                      key={defectKey(d)}
                      dataKey={defectKey(d)}
                      name={`${d.kode} - ${d.deskripsi}`}
                      stackId="a"
                      fill={SERIES_COLORS[i]}
                      stroke="#ffffff"
                      strokeWidth={1}
                      maxBarSize={56}
                    />
                  ))}
                  {hasOther && (
                    <Bar
                      dataKey="__other"
                      name="Lainnya"
                      stackId="a"
                      fill={OTHER_COLOR}
                      stroke="#ffffff"
                      strokeWidth={1}
                      maxBarSize={56}
                    />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title={`Pareto Defect Keseluruhan (${fieldLabel})`}
              subtitle={`${Math.min(
                TOP_PARETO,
                grand.rekap_defect.length,
              )} defect terbanyak, ${periodeLabel}`}
              className="xl:col-span-2"
            >
              {paretoData.length === 0 ? (
                <p className="text-xs text-gray-500 text-center py-10">
                  Tidak ada defect
                </p>
              ) : (
                <ResponsiveContainer
                  width="100%"
                  height={Math.max(160, paretoData.length * 36 + 24)}
                >
                  <BarChart
                    data={paretoData}
                    layout="vertical"
                    margin={{ top: 4, right: 110, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid
                      horizontal={false}
                      stroke="#e5e7eb"
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      type="number"
                      tick={axisTick}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={fmtCompact}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      tick={{ ...axisTick, fill: '#374151', fontWeight: 600 }}
                      axisLine={{ stroke: '#d1d5db' }}
                      tickLine={false}
                      width={64}
                    />
                    <Tooltip
                      cursor={{ fill: '#f3f4f6' }}
                      content={
                        <ChartTooltip
                          render={(p: any[]) => {
                            const d = p[0].payload;
                            return (
                              <>
                                <p className="font-bold text-gray-900">
                                  {d.name}
                                </p>
                                <p className="text-gray-500 mb-1">
                                  {d.deskripsi}
                                </p>
                                <TooltipRow
                                  label={fieldLabel}
                                  value={fmtQty(d.value)}
                                  bold
                                />
                                <TooltipRow
                                  label="Porsi"
                                  value={fmtPersen(d.persen)}
                                />
                              </>
                            );
                          }}
                        />
                      }
                    />
                    <Bar
                      dataKey="value"
                      fill={PRIMARY_COLOR}
                      radius={[0, 4, 4, 0]}
                      barSize={20}
                    >
                      <LabelList
                        dataKey="value"
                        position="right"
                        content={(props: any) => {
                          const { x, y, width, height, index } = props;
                          const d = paretoData[index];
                          if (!d) return null;
                          return (
                            <text
                              x={x + width + 6}
                              y={y + height / 2}
                              dominantBaseline="central"
                              fontSize={11}
                              fill="#374151"
                            >
                              <tspan fontWeight={600}>{fmtQty(d.value)}</tspan>
                              <tspan fill="#6b7280">
                                {' '}
                                · {fmtPersen(d.persen)}
                              </tspan>
                            </text>
                          );
                        }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartCard>
          </div>

          {/* ── Rekap keseluruhan ── */}
          <div className="bg-white rounded-lg shadow-md border border-gray-200 overflow-hidden mb-4">
            <div className="bg-gradient-to-r from-violet-500 to-purple-600 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-white text-base sm:text-lg font-bold">
                Rekap Defect Keseluruhan
              </h3>
              <span className="text-xs text-white bg-white bg-opacity-20 px-3 py-0.5 rounded-full font-semibold">
                {fmtQty(grand.jumlah_data)} data ·{' '}
                {fmtQty(grand.total_qty_druk)} druk ·{' '}
                {fmtQty(grand.total_qty_lp)} lp · {fmtQty(grand.total_qty_pcs)}{' '}
                pcs
              </span>
            </div>
            <div className="p-3 sm:p-4">
              <RekapDefectTable
                defects={grand.rekap_defect}
                fieldLabel={fieldLabel.toLowerCase()}
                colorOf={colorOf}
              />
            </div>
          </div>

          {/* ── Per bulan ── */}
          <div className="bg-white rounded-lg shadow-md border border-gray-200 overflow-hidden">
            <div className="bg-gradient-to-r from-violet-500 to-purple-600 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-white text-base sm:text-lg font-bold">
                Rekap per Bulan
              </h3>
              <div className="flex gap-2">
                <button
                  onClick={() =>
                    setOpenMonths(new Set(months.map((m) => m.bulan)))
                  }
                  className="text-xs text-white bg-white bg-opacity-20 hover:bg-opacity-30 px-3 py-1 rounded-full font-semibold"
                >
                  Buka semua
                </button>
                <button
                  onClick={() => setOpenMonths(new Set())}
                  className="text-xs text-white bg-white bg-opacity-20 hover:bg-opacity-30 px-3 py-1 rounded-full font-semibold"
                >
                  Tutup semua
                </button>
              </div>
            </div>
            {months.length === 0 ? (
              <p className="p-8 text-center text-gray-500 text-sm">
                Tidak ada data
              </p>
            ) : (
              <div className="divide-y divide-gray-200">
                {months.map((m) => {
                  const open = openMonths.has(m.bulan);
                  const showDetail = detailMonths.has(m.bulan);
                  return (
                    <div key={m.bulan}>
                      <button
                        type="button"
                        onClick={() => toggle(setOpenMonths, m.bulan)}
                        className={`w-full flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-left transition-colors ${
                          open ? 'bg-violet-50' : 'hover:bg-gray-50'
                        }`}
                      >
                        <span className="flex items-center gap-2 font-bold text-gray-800 text-sm">
                          <span className="text-violet-600 w-3">
                            {open ? '▾' : '▸'}
                          </span>
                          {fmtBulan(m.bulan)}
                        </span>
                        <span className="text-xs text-gray-600">
                          {m.jumlah_data === 0 ? (
                            <span className="text-gray-400">0 data</span>
                          ) : (
                            <>
                              <b className="text-gray-800">
                                {fmtQty(m.jumlah_data)}
                              </b>{' '}
                              data · {fmtQty(m.total_qty_druk)} druk ·{' '}
                              {fmtQty(m.total_qty_lp)} lp ·{' '}
                              <b className="text-gray-800">
                                {fmtQty(m.total_qty_pcs)} pcs
                              </b>
                            </>
                          )}
                        </span>
                      </button>
                      {open && (
                        <div className="px-4 pb-4 pt-1 bg-violet-50/40 space-y-3">
                          <RekapDefectTable
                            defects={m.rekap_defect}
                            fieldLabel={fieldLabel.toLowerCase()}
                            colorOf={colorOf}
                          />
                          {m.jumlah_data > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => toggle(setDetailMonths, m.bulan)}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-violet-600 hover:text-violet-800 hover:bg-violet-50 border border-violet-200 bg-white transition-colors"
                              >
                                {showDetail
                                  ? 'Sembunyikan data'
                                  : `Lihat ${m.jumlah_data} data`}
                              </button>
                              {showDetail && (
                                <DetailBulan
                                  bulan={m.bulan}
                                  filters={applied}
                                  onOpenDetail={onOpenDetail}
                                />
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}

export default RekapTambahBahan;
