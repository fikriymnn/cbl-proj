import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import Loading from '../../Loading';
import Select from 'react-select';
import RekapTambahBahan from './RekapTambahBahan';

// ─── Types & Constants ────────────────────────────────────────────────────────

type TabType = 'pemakaian' | 'persiapan';
type MainTab = TabType | 'rekap';

const API = import.meta.env.VITE_API_LINK;
const API_P1 = import.meta.env.VITE_API_LINK_P1;

// endpoint per tab
const ENDPOINT: Record<TabType, string> = {
  persiapan: '/gudangRM/tambahBahanPersiapan',
  pemakaian: '/gudangRM/tambahBahanPemakaian',
};

// field defect (nama array berbeda per tab)
const DEFECT_KEY: Record<TabType, string> = {
  persiapan: 'tambah_bahan_persiapan_defect',
  pemakaian: 'tambah_bahan_pemakaian_defect',
};

const STATUS_COMMON = [
  'request qc',
  'approve qc',
  'approve gudang',
  'reject qc',
  'reject gudang',
];

// "request qc pemakaian" hanya ada di tab Persiapan
const STATUS_OPTIONS: Record<TabType, { value: string; label: string }[]> = {
  persiapan: [
    { value: '', label: 'Semua' },
    ...[...STATUS_COMMON, 'request qc pemakaian', 'done'].map((s) => ({
      value: s,
      label: s,
    })),
  ],
  pemakaian: [
    { value: '', label: 'Semua' },
    ...[...STATUS_COMMON, 'done'].map((s) => ({ value: s, label: s })),
  ],
};

const STATUS_TIKET_OPTIONS = [
  { value: '', label: 'Semua' },
  { value: 'incoming', label: 'Incoming' },
  { value: 'history', label: 'History' },
];

// filter tanggal tambahan (key dipakai sebagai start_<key> / end_<key>)
const DATE_FILTERS: Record<TabType, { key: string; label: string }[]> = {
  persiapan: [
    { key: 'tgl_request', label: 'Tgl Request' },
    { key: 'tgl_qc', label: 'Tgl QC' },
    { key: 'tgl_gudang', label: 'Tgl Gudang' },
    { key: 'tgl_qc_pemakaian', label: 'Tgl QC Pemakaian' },
    { key: 'tgl_pakai', label: 'Tgl Pakai' },
  ],
  pemakaian: [
    { key: 'tgl_request', label: 'Tgl Request' },
    { key: 'tgl_qc', label: 'Tgl QC' },
    { key: 'tgl_gudang', label: 'Tgl Gudang' },
  ],
};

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

type DateRange = { start: string; end: string };
interface Filters {
  status: { value: string; label: string };
  statusTiket: { value: string; label: string };
  search: string;
  dates: Record<string, DateRange>;
}

type SortDir = 'asc' | 'desc';
interface SortState {
  key: string;
  dir: SortDir;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function pad(n: number) {
  return String(n).padStart(2, '0');
}
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function firstOfMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}
function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '-';
  return (
    d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }) +
    ' ' +
    d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  );
}
function fmtQty(val: number | null | undefined) {
  if (val == null) return '-';
  return val.toLocaleString('id-ID');
}

const norm = (v: any) =>
  String(v ?? '')
    .trim()
    .toLowerCase();
// poin di dalam waste (3.2.3 - debu kertas, dst.)
const getKendala = (w: any): any[] =>
  Array.isArray(w?.kendala) ? w.kendala : [];
// id JO untuk /reportWasteByJo. Sesuaikan jika field di API berbeda.
const getIdJo = (row: any) =>
  row?.id_jo ?? row?.job_order?.id_jo ?? row?.job_order?.id;

// Semua mesin unik untuk satu kode waste (dari operator_inspektor[].mesin)
const getUniqueMesin = (w: any): string[] => {
  const list = Array.isArray(w?.operator_inspektor) ? w.operator_inspektor : [];
  const set = new Set<string>();
  list.forEach((item: any) => {
    const mesin = item?.mesin ? String(item.mesin).trim() : '';
    if (mesin) set.add(mesin);
  });
  return Array.from(set);
};

function buildDefaultFilters(): Filters {
  return {
    status: STATUS_OPTIONS.persiapan[0],
    statusTiket: STATUS_TIKET_OPTIONS[0],
    search: '',
    dates: {
      tgl_request: { start: firstOfMonth(), end: todayStr() },
    },
  };
}

// response list: { status, success, data: [...] }
function normalizeList(resData: any): any[] {
  return Array.isArray(resData?.data) ? resData.data : [];
}

// ambil array defect dari row sesuai tab
function getDefects(row: any, type: TabType): any[] {
  return Array.isArray(row?.[DEFECT_KEY[type]]) ? row[DEFECT_KEY[type]] : [];
}
function defectQty(d: any) {
  return (d.qty_tambah_bahan_druk ?? 0) + (d.qty_tambah_bahan_lp ?? 0);
}
// qty_pcs = qty druk × isi mounting terpilih. Tanpa mounting terpilih → '-'
function fmtPcs(qtyPcs: number | null | undefined, isiMounting: any) {
  if (!Number(isiMounting)) return '-';
  return fmtQty(qtyPcs ?? 0);
}
const NO_MOUNTING_TITLE =
  'JO belum punya mounting terpilih, pcs tidak bisa dihitung';

function toTime(iso: string | null | undefined) {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return isNaN(t) ? null : t;
}

// Cache di level modul: waste master cukup diambil sekali
let wasteMasterCache: Promise<any> | null = null;

function fetchWasteMaster(): Promise<any> {
  if (!wasteMasterCache) {
    wasteMasterCache = axios
      .get(`${API}/master/produksi/wasteKendalaFormating`, {})
      .then((res) => res.data.waste)
      .catch((err) => {
        wasteMasterCache = null; // gagal → boleh dicoba lagi
        throw err;
      });
  }
  return wasteMasterCache;
}

// GET master (cache) + GET P1 (per JO) → POST /reportWasteByJo
async function fetchWasteByJo(noJo: string, idJo: any): Promise<any> {
  const master = await fetchWasteMaster();

  const res = await axios.post(
    `${API}/reportWasteByJo`,
    {
      data_waste_master: master,
      no_jo: noJo,
      id_jo: idJo,
    },
    { withCredentials: true },
  );
  return res.data;
}

// nilai yang dipakai untuk sorting tiap kolom
const SORT_VALUE: Record<
  string,
  (row: any, type: TabType) => string | number | null
> = {
  no_jo: (r) => r.no_jo ?? null,
  nama_kertas: (r) => r.nama_kertas ?? null,
  qty_request: (r) => r.qty_tambah_bahan_druk ?? null,
  qty_pakai: (r) => r.qty_pakai_tambah_bahan_druk ?? null,
  defect: (r, t) =>
    t === 'pemakaian'
      ? getDefects(r, t).reduce((sum, d) => sum + (d.qty_pcs ?? 0), 0)
      : getDefects(r, t).reduce((sum, d) => sum + defectQty(d), 0),
  tgl_request: (r) => toTime(r.tgl_request),
  tgl_qc: (r) => toTime(r.tgl_qc),
  tgl_gudang: (r) => toTime(r.tgl_gudang),
  tgl_pakai: (r) => toTime(r.tgl_pakai),
  tgl_qc_pemakaian: (r) => toTime(r.tgl_qc_pemakaian),
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const s = status?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    'request qc': 'bg-yellow-100 text-yellow-800 border-yellow-200',
    'approve qc': 'bg-blue-100 text-blue-700 border-blue-200',
    'approve gudang': 'bg-teal-100 text-teal-700 border-teal-200',
    'reject qc': 'bg-red-100 text-red-700 border-red-200',
    'reject gudang': 'bg-red-100 text-red-700 border-red-200',
    'request qc pemakaian': 'bg-orange-100 text-orange-700 border-orange-200',
    done: 'bg-green-100 text-green-700 border-green-200',
    incoming: 'bg-indigo-100 text-indigo-700 border-indigo-200',
    history: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  const cls = map[s] ?? 'bg-gray-100 text-gray-700 border-gray-200';
  return (
    <span
      className={`inline-flex px-2 py-0.5 text-[10px] font-semibold rounded-full border whitespace-nowrap capitalize ${cls}`}
    >
      {status || '-'}
    </span>
  );
}

function SortTh({
  label,
  k,
  sort,
  onSort,
}: {
  label: string;
  k: string;
  sort: SortState | null;
  onSort: (k: string) => void;
}) {
  const active = sort?.key === k;
  return (
    <th
      onClick={() => onSort(k)}
      className="p-2 sm:p-3 whitespace-nowrap cursor-pointer select-none hover:bg-gray-50"
    >
      {label}
      <span className={`ml-1 ${active ? 'text-violet-600' : 'text-gray-300'}`}>
        {active ? (sort!.dir === 'asc' ? '▲' : '▼') : '↕'}
      </span>
    </th>
  );
}

// ─── Detail Modal ─────────────────────────────────────────────────────────────

function DetailModal({
  id,
  type,
  onClose,
}: {
  id: number;
  type: TabType;
  onClose: () => void;
}) {
  const [row, setRow] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);

  // histori waste per JO
  const [wasteJo, setWasteJo] = useState<any | null>(null);
  const [wasteLoading, setWasteLoading] = useState(false);
  const [wasteError, setWasteError] = useState(false);

  // GET /gudangRM/tambahBahan{Persiapan|Pemakaian}/:id
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setIsLoading(true);
        setError(false);
        const res = await axios.get(
          `${import.meta.env.VITE_API_LINK}${ENDPOINT[type]}/${id}`,
          { withCredentials: true },
        );
        console.log('fetchDetail', type, id, res.data);
        if (!cancelled) setRow(res.data?.data ?? null);
      } catch (err) {
        console.error(err);
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, type]);

  // no_jo & id_jo diambil dari detail (fallback ke job_order)
  const noJo: string | null = row?.no_jo ?? row?.job_order?.no_jo ?? null;
  const idJo = getIdJo(row);

  // GET master (cache) + P1 (per JO), lalu POST /reportWasteByJo
  useEffect(() => {
    if (!noJo) return;
    let cancelled = false;
    (async () => {
      try {
        setWasteLoading(true);
        setWasteError(false);
        setWasteJo(null);
        const data = await fetchWasteByJo(noJo, idJo);
        console.log('fetchWasteByJo', noJo, data);
        const joData = data?.dataWasteByJo?.[0] ?? data;
        if (!cancelled) setWasteJo(joData ?? null);
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setWasteJo(null);
          setWasteError(true);
        }
      } finally {
        if (!cancelled) setWasteLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [noJo, idJo]);

  const wastes: any[] = useMemo(
    () =>
      [...(Array.isArray(wasteJo?.defects) ? wasteJo.defects : [])].sort(
        (a: any, b: any) => (b.total_defect ?? 0) - (a.total_defect ?? 0),
      ),
    [wasteJo],
  );

  const defects: any[] = useMemo(() => getDefects(row, type), [row, type]);
  // kode defect tambah bahan (mis. C-11, 3.2.3)
  const defectCodes = useMemo(
    () => new Set(defects.map((d) => norm(d.kode))),
    [defects],
  );

  // semua kode di sisi waste: kode waste (C-11) + kode poin (3.2.3)
  const wasteCodes = useMemo(
    () =>
      new Set([
        ...wastes.map((w) => norm(w.kode_waste)),
        ...wastes.flatMap((w) =>
          getKendala(w).map((k: any) => norm(k.kode_kendala)),
        ),
      ]),
    [wastes],
  );

  const isPointMatch = (k: any) => defectCodes.has(norm(k.kode_kendala));

  // kartu waste "Sama" jika kode waste ATAU salah satu poinnya cocok
  const isWasteMatch = (w: any) =>
    defectCodes.has(norm(w.kode_waste)) || getKendala(w).some(isPointMatch);

  // hitung per kartu waste
  const matchCount = wastes.filter(isWasteMatch).length;
  // hitung per kartu defect (kanan)
  const defectMatchCount = defects.filter((d) =>
    wasteCodes.has(norm(d.kode)),
  ).length;
  if (isLoading) return <Loading />;

  if (error || !row) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 text-center">
          <p className="text-sm text-gray-700 mb-4">
            Gagal memuat detail tambah bahan.
          </p>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-300 hover:bg-gray-400 text-gray-700 font-semibold rounded-lg transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    );
  }

  const jo = row.job_order;

  // Alur tiket: setiap step punya tanggal, user, dan catatan
  const steps: { title: string; tgl: any; user: any; note: any }[] = [
    {
      title: 'Request',
      tgl: row.tgl_request,
      user: row.user_request?.nama,
      note: row.note,
    },
    {
      title: 'QC',
      tgl: row.tgl_qc,
      user: row.user_qc?.nama,
      note: row.note_qc,
    },
    {
      title: 'Gudang',
      tgl: row.tgl_gudang,
      user: row.user_gudang?.nama,
      note: row.note_gudang,
    },
  ];
  if (type === 'persiapan') {
    steps.push(
      {
        title: 'Pakai',
        tgl: row.tgl_pakai,
        user: null,
        note: null,
      },
      {
        title: 'QC Pemakaian',
        tgl: row.tgl_qc_pemakaian,
        user: row.user_qc_pemakaian?.nama,
        note: row.note_qc_pemakaian,
      },
    );
  }

  const info: [string, any][] = [
    ['No JO', row.no_jo ?? jo?.no_jo],
    ['No SO', jo?.no_so],
    ['No IO', jo?.no_io],
    ['Customer', jo?.customer],
    ['Produk', jo?.produk],
    ['Kertas', row.nama_kertas],
    ['Status JO', jo?.status_jo],
    ['PO Qty', fmtQty(jo?.po_qty)],
    ['Qty Druk JO', fmtQty(jo?.qty_druk)],
    ['Qty LP JO', fmtQty(jo?.qty_lp)],
  ];

  return (
    <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full max-h-[90vh] flex flex-col">
        <div className="bg-gradient-to-r from-violet-600 to-purple-600 px-6 py-4 text-white rounded-t-2xl flex justify-between items-start flex-shrink-0">
          <div>
            <h3 className="text-lg font-bold">
              Detail Tambah Bahan{' '}
              {type === 'persiapan' ? 'Persiapan' : 'Pemakaian'}
            </h3>
            <p className="text-violet-200 text-sm mt-0.5">{row.no_jo}</p>
            <p className="text-violet-200 text-xs mt-0.5 truncate max-w-md">
              {jo?.produk}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-white hover:text-violet-200 text-2xl font-bold leading-none ml-4"
          >
            ×
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4">
          {/* Status */}
          <div className="flex flex-wrap gap-2">
            <StatusBadge status={row.status} />
            <StatusBadge status={row.status_tiket} />
          </div>

          {/* Info JO */}
          <div className="bg-gray-50 rounded-xl p-4">
            <h4 className="text-sm font-semibold text-gray-700 mb-3">
              Informasi JO
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
              {info.map(([label, val]) => (
                <div key={label}>
                  <p className="text-gray-400 font-medium mb-0.5">{label}:</p>
                  <p className="text-gray-800 font-semibold">{val ?? '-'}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Qty */}
          <div className="bg-sky-50 rounded-xl p-4 border border-sky-200">
            <h4 className="text-xs font-semibold text-sky-700 mb-3">
              Qty Tambah Bahan
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-white rounded-lg border border-sky-200 px-3 py-2">
                <p className="text-gray-400 mb-0.5">Request Druk</p>
                <p className="font-bold text-blue-600">
                  {fmtQty(row.qty_tambah_bahan_druk)}
                </p>
              </div>
              <div className="bg-white rounded-lg border border-sky-200 px-3 py-2">
                <p className="text-gray-400 mb-0.5">Request LP</p>
                <p className="font-bold text-blue-600">
                  {fmtQty(row.qty_tambah_bahan_lp)}
                </p>
              </div>
              {type === 'pemakaian' && (
                <>
                  <div className="bg-white rounded-lg border border-sky-200 px-3 py-2">
                    <p className="text-gray-400 mb-0.5">Isi Mounting</p>
                    <p className="font-bold text-gray-700">
                      {Number(row.isi_mounting)
                        ? fmtQty(row.isi_mounting)
                        : '-'}
                    </p>
                  </div>
                  <div className="bg-white rounded-lg border border-sky-200 px-3 py-2">
                    <p className="text-gray-400 mb-0.5">Request Pcs</p>
                    <p className="font-bold text-violet-600">
                      {fmtPcs(row.qty_pcs, row.isi_mounting)}
                    </p>
                  </div>
                </>
              )}
              {type === 'persiapan' && (
                <>
                  <div className="bg-white rounded-lg border border-sky-200 px-3 py-2">
                    <p className="text-gray-400 mb-0.5">Pakai Druk</p>
                    <p className="font-bold text-indigo-600">
                      {fmtQty(row.qty_pakai_tambah_bahan_druk)}
                    </p>
                  </div>
                  <div className="bg-white rounded-lg border border-sky-200 px-3 py-2">
                    <p className="text-gray-400 mb-0.5">Pakai LP</p>
                    <p className="font-bold text-indigo-600">
                      {fmtQty(row.qty_pakai_tambah_bahan_lp)}
                    </p>
                  </div>
                </>
              )}
            </div>
            {type === 'pemakaian' && !Number(row.isi_mounting) && (
              <p className="text-[11px] text-amber-700 mt-2">
                JO belum punya mounting terpilih, qty pcs belum bisa dihitung.
              </p>
            )}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-600">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-green-100 border border-green-400" />
              Kode sama (ada di waste &amp; defect tambah bahan)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-red-100 border border-red-400" />
              Kode berbeda (hanya ada di salah satu sisi)
            </span>
          </div>

          {/* Histori Waste (kiri) + Defect (kanan) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Histori Waste */}
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
              <div className="flex items-center justify-between mb-3 gap-2">
                <h4 className="text-xs font-semibold text-gray-700">
                  Histori Waste JO ({wastes.length})
                </h4>
                {wastes.length > 0 && (
                  <span className="text-[10px] font-semibold text-gray-700 bg-white border border-gray-200 rounded-full px-2 py-0.5 whitespace-nowrap">
                    {matchCount} sama · {wastes.length - matchCount} beda
                  </span>
                )}
              </div>

              {wasteLoading ? (
                <p className="text-xs text-gray-500 text-center py-6">
                  Memuat histori waste...
                </p>
              ) : wasteError ? (
                <p className="text-xs text-red-600 text-center py-6">
                  Gagal memuat histori waste.
                </p>
              ) : wastes.length === 0 ? (
                <p className="text-xs text-gray-500 text-center py-6">
                  Tidak ada histori waste
                </p>
              ) : (
                <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                  {wastes.map((w: any, wi: number) => {
                    const points = getKendala(w);
                    // kartu dianggap "Sama" jika ada minimal satu poin yang kodenya sama
                    const matched = isWasteMatch(w);
                    return (
                      <div
                        key={w.kode_waste ?? wi}
                        className={`rounded-lg border px-3 py-2 text-xs ${
                          matched
                            ? 'bg-green-50 border-green-300'
                            : 'bg-red-50 border-red-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-1.5">
                          <div className="min-w-0">
                            <span className="font-bold text-gray-800">
                              {w.kode_waste}
                            </span>
                            <span className="font-medium text-gray-700">
                              {' '}
                              - {w.waste_desc}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <span
                              className={`text-[10px] font-semibold rounded px-1.5 py-0.5 whitespace-nowrap ${
                                matched
                                  ? 'bg-green-100 text-green-700'
                                  : 'bg-red-100 text-red-700'
                              }`}
                            >
                              {matched ? 'Sama' : 'Beda'}
                            </span>
                            <span className="text-[10px] font-semibold text-gray-700 bg-white border border-gray-200 rounded px-1.5 py-0.5 whitespace-nowrap">
                              {fmtQty(w.total_defect)}
                            </span>
                          </div>
                        </div>

                        {points.length > 0 ? (
                          <div className="space-y-0.5 text-[11px]">
                            {points.map((k: any, ki: number) => {
                              const pm = isPointMatch(k);
                              return (
                                <div
                                  key={ki}
                                  className={`flex justify-between gap-2 rounded px-1.5 py-0.5 ${
                                    pm ? 'bg-green-100' : ''
                                  }`}
                                >
                                  <span
                                    className={
                                      pm
                                        ? 'text-green-800 font-semibold'
                                        : 'text-gray-600'
                                    }
                                  >
                                    ✤ {k.kategori_kendala} - {k.kode_kendala} -{' '}
                                    {k.kendala_desc}
                                  </span>
                                  <span className="font-semibold text-gray-700 whitespace-nowrap">
                                    {fmtQty(k.calculated_defect)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-[11px] text-gray-400">
                            Tidak ada poin kendala
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Defect */}
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
              <div className="flex items-center justify-between mb-3 gap-2">
                <h4 className="text-xs font-semibold text-gray-700">
                  Defect Tambah Bahan ({defects.length})
                </h4>
                {defects.length > 0 && (
                  <span className="text-[10px] font-semibold text-gray-700 bg-white border border-gray-200 rounded-full px-2 py-0.5 whitespace-nowrap">
                    {defectMatchCount} sama ·{' '}
                    {defects.length - defectMatchCount} beda
                  </span>
                )}
              </div>
              {defects.length === 0 ? (
                <p className="text-xs text-gray-500 text-center py-6">
                  Tidak ada defect
                </p>
              ) : (
                <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                  {defects.map((d: any, di: number) => {
                    const matched = wasteCodes.has(norm(d.kode));
                    return (
                      <div
                        key={d.id ?? di}
                        className={`rounded-lg border grid grid-cols-2 gap-2 px-3 py-2 text-xs ${
                          matched
                            ? 'bg-green-50 border-green-300'
                            : 'bg-red-50 border-red-300'
                        }`}
                      >
                        <div>
                          <p className="text-gray-400 mb-0.5">Kode</p>
                          <p className="font-bold text-gray-800">{d.kode}</p>
                        </div>
                        <div>
                          <p className="text-gray-400 mb-0.5">Deskripsi</p>
                          <p className="font-medium text-gray-700">
                            {d.deskripsi}
                          </p>
                        </div>
                        <div>
                          <p className="text-gray-400 mb-0.5">Qty Druk</p>
                          <p className="font-bold text-red-600">
                            {fmtQty(d.qty_tambah_bahan_druk)}
                          </p>
                        </div>
                        <div className="flex items-end justify-between gap-2">
                          <div>
                            <p className="text-gray-400 mb-0.5">Qty LP</p>
                            <p className="font-bold text-red-600">
                              {fmtQty(d.qty_tambah_bahan_lp)}
                            </p>
                          </div>
                          <span
                            className={`text-[10px] font-semibold rounded px-1.5 py-0.5 whitespace-nowrap ${
                              matched
                                ? 'bg-green-100 text-green-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {matched ? 'Sama' : 'Beda'}
                          </span>
                        </div>
                        {type === 'pemakaian' && (
                          <div>
                            <p className="text-gray-400 mb-0.5">Qty Pcs</p>
                            <p className="font-bold text-violet-700">
                              {fmtPcs(d.qty_pcs, row.isi_mounting)}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Alur tiket */}
          <div className="bg-gray-50 rounded-xl p-4">
            <h4 className="text-sm font-semibold text-gray-700 mb-3">
              Alur Tiket
            </h4>
            <div className="space-y-2">
              {steps.map((s) => {
                const done = !!s.tgl;
                return (
                  <div
                    key={s.title}
                    className={`rounded-lg border px-3 py-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs ${
                      done
                        ? 'bg-white border-green-200'
                        : 'bg-gray-50 border-gray-200 opacity-60'
                    }`}
                  >
                    <div>
                      <p className="text-gray-400 mb-0.5">Tahap</p>
                      <p className="font-semibold text-gray-800">{s.title}</p>
                    </div>
                    <div>
                      <p className="text-gray-400 mb-0.5">Tanggal</p>
                      <p className="font-medium text-gray-700">
                        {fmtDateTime(s.tgl)}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-400 mb-0.5">User</p>
                      <p className="font-medium text-gray-700">
                        {s.user || '-'}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-400 mb-0.5">Catatan</p>
                      <p className="font-medium text-gray-700">
                        {s.note || '-'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-gray-50 rounded-b-2xl flex justify-end flex-shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-300 hover:bg-gray-400 text-gray-700 font-semibold rounded-lg transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Panel per tab (filter + top defect + tabel) ──────────────────────────────

function TambahBahanPanel({ type }: { type: TabType }) {
  const [isLoading, setIsLoading] = useState(false);
  const [rows, setRows] = useState<any[]>([]);

  // draft = isi form; applied = filter yang benar-benar dikirim ke API
  const [draft, setDraft] = useState<Filters>(() => {
    const f = buildDefaultFilters();
    f.status = STATUS_OPTIONS[type][0];
    return f;
  });
  const [applied, setApplied] = useState<Filters>(draft);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [sort, setSort] = useState<SortState | null>(null);

  const fetchData = useCallback(async () => {
    const url = `${import.meta.env.VITE_API_LINK}${ENDPOINT[type]}`;
    const params: Record<string, any> = {
      status: applied.status.value || undefined,
      status_tiket: applied.statusTiket.value || undefined,
      search: applied.search.trim() || undefined,
    };
    Object.entries(applied.dates).forEach(([key, r]) => {
      if (r.start) params[`start_${key}`] = r.start;
      if (r.end) params[`end_${key}`] = r.end;
    });

    try {
      setIsLoading(true);
      const res = await axios.get(url, { params, withCredentials: true });
      console.log('fetchData', res.data);
      setRows(normalizeList(res.data));
    } catch (err) {
      console.error(err);
      setRows([]);
    } finally {
      setIsLoading(false);
    }
  }, [type, applied]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // klik: asc → desc → kembali ke urutan asli
  const handleSort = (key: string) => {
    setSort((prev) => {
      if (prev?.key !== key) return { key, dir: 'asc' };
      if (prev.dir === 'asc') return { key, dir: 'desc' };
      return null;
    });
  };

  const sortedRows = useMemo(() => {
    if (!sort) return rows;
    const getVal = SORT_VALUE[sort.key];
    if (!getVal) return rows;
    const mul = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = getVal(a, type);
      const vb = getVal(b, type);
      if (va == null && vb == null) return 0;
      if (va == null) return 1; // kosong selalu di bawah
      if (vb == null) return -1;
      if (typeof va === 'string' && typeof vb === 'string') {
        return va.localeCompare(vb, 'id', { numeric: true }) * mul;
      }
      return ((va as number) - (vb as number)) * mul;
    });
  }, [rows, sort, type]);

  // Top 5 defect (diagregasi dari data yang sedang tampil)
  const topDefects = useMemo(() => {
    const map = new Map<
      string,
      {
        kode: string;
        deskripsi: string;
        druk: number;
        lp: number;
        pcs: number;
      }
    >();
    rows.forEach((row) =>
      getDefects(row, type).forEach((d) => {
        const key = d.kode ?? '-';
        const cur = map.get(key) ?? {
          kode: d.kode ?? '-',
          deskripsi: d.deskripsi ?? '',
          druk: 0,
          lp: 0,
          pcs: 0,
        };
        cur.druk += d.qty_tambah_bahan_druk ?? 0;
        cur.lp += d.qty_tambah_bahan_lp ?? 0;
        cur.pcs += d.qty_pcs ?? 0;
        map.set(key, cur);
      }),
    );
    return (
      [...map.values()]
        // Pemakaian: total = pcs (druk × isi mounting); persiapan tetap druk + lp
        .map((x) => ({
          ...x,
          total: type === 'pemakaian' ? x.pcs : x.druk + x.lp,
        }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 5)
    );
  }, [rows, type]);

  const setDate = (key: string, field: 'start' | 'end', value: string) => {
    setDraft((prev) => ({
      ...prev,
      dates: {
        ...prev.dates,
        [key]: {
          ...(prev.dates[key] ?? { start: '', end: '' }),
          [field]: value,
        },
      },
    }));
  };

  const handleApply = () => {
    setApplied(draft);
  };

  const handleReset = () => {
    const f = buildDefaultFilters();
    f.status = STATUS_OPTIONS[type][0];
    setDraft(f);
    setApplied(f);
    setSort(null);
  };

  const dateFilters = DATE_FILTERS[type];
  const advancedFilters = dateFilters.filter((d) => d.key !== 'tgl_request');
  const activeAdvancedCount = useMemo(
    () =>
      advancedFilters.filter(
        (d) => draft.dates[d.key]?.start || draft.dates[d.key]?.end,
      ).length,
    [advancedFilters, draft.dates],
  );

  const inputCls =
    'w-full rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 sm:py-2.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-violet-400 transition-all';

  const colCount = type === 'persiapan' ? 11 : 9;

  return (
    <>
      {isLoading && <Loading />}
      {detailId != null && (
        <DetailModal
          id={detailId}
          type={type}
          onClose={() => setDetailId(null)}
        />
      )}

      {/* ── Filter Card ── */}
      <div className="bg-white rounded-lg shadow-md border border-gray-200 overflow-hidden mb-4">
        <div className="p-3 sm:p-4 md:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-4">
            <div className="flex flex-col gap-2">
              <label className="text-xs sm:text-sm text-gray-600 font-medium">
                Request Dari:
              </label>
              <input
                type="date"
                value={draft.dates.tgl_request?.start ?? ''}
                onChange={(e) =>
                  setDate('tgl_request', 'start', e.target.value)
                }
                className={inputCls}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs sm:text-sm text-gray-600 font-medium">
                Request Sampai:
              </label>
              <input
                type="date"
                value={draft.dates.tgl_request?.end ?? ''}
                onChange={(e) => setDate('tgl_request', 'end', e.target.value)}
                className={inputCls}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs sm:text-sm text-gray-600 font-medium">
                Status:
              </label>
              <Select
                options={STATUS_OPTIONS[type]}
                value={draft.status}
                onChange={(sel: any) =>
                  setDraft((p) => ({
                    ...p,
                    status: sel ?? STATUS_OPTIONS[type][0],
                  }))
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
                placeholder="No JO..."
                className={inputCls}
              />
            </div>
          </div>

          {/* Filter tanggal lanjutan */}
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-xs sm:text-sm text-violet-600 hover:text-violet-800 font-medium mb-3"
          >
            {showAdvanced ? '▾' : '▸'} Filter tanggal lainnya
            {activeAdvancedCount > 0 && ` (${activeAdvancedCount} aktif)`}
          </button>
          {showAdvanced && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 mb-4">
              {advancedFilters.map((d) => (
                <div key={d.key} className="flex flex-col gap-2">
                  <label className="text-xs sm:text-sm text-gray-600 font-medium">
                    {d.label}:
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={draft.dates[d.key]?.start ?? ''}
                      onChange={(e) => setDate(d.key, 'start', e.target.value)}
                      className={inputCls}
                    />
                    <span className="text-gray-400 text-xs">s/d</span>
                    <input
                      type="date"
                      value={draft.dates[d.key]?.end ?? ''}
                      onChange={(e) => setDate(d.key, 'end', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-3 justify-end">
            <button
              onClick={handleReset}
              className="w-full sm:w-auto bg-red-500 hover:bg-red-600 transition-all rounded-lg px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-white"
            >
              Reset Filter
            </button>
            <button
              onClick={handleApply}
              className="w-full sm:w-auto bg-violet-600 hover:bg-violet-700 transition-all rounded-lg px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-white"
            >
              Terapkan Filter
            </button>
          </div>
        </div>
      </div>

      {/* ── Top 5 Defect ── */}
      <div className="bg-white rounded-lg shadow-md border border-gray-200 overflow-hidden mb-4">
        <div className="bg-gradient-to-r from-red-500 to-rose-600 p-3 sm:p-4">
          <h3 className="text-white text-base sm:text-lg font-bold">
            Top 5 Defect
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-white">
              <tr className="text-left text-xs font-semibold text-gray-600">
                <th className="p-2 sm:p-3">#</th>
                <th className="p-2 sm:p-3">Kode</th>
                <th className="p-2 sm:p-3">Deskripsi</th>
                <th className="p-2 sm:p-3 text-right">Qty Druk</th>
                <th className="p-2 sm:p-3 text-right">Qty LP</th>
                <th className="p-2 sm:p-3 text-right">
                  {type === 'pemakaian' ? 'Total Pcs' : 'Total Defect'}
                </th>
              </tr>
            </thead>
            <tbody>
              {topDefects.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="p-6 text-center text-gray-500 text-sm"
                  >
                    Tidak ada defect
                  </td>
                </tr>
              ) : (
                topDefects.map((d, i) => (
                  <tr
                    key={d.kode}
                    className="border-b hover:bg-red-50 transition-colors"
                  >
                    <td className="p-2 sm:p-3 text-xs text-gray-500">
                      {i + 1}
                    </td>
                    <td className="p-2 sm:p-3 text-xs font-bold text-gray-800">
                      {d.kode}
                    </td>
                    <td className="p-2 sm:p-3 text-xs text-gray-700">
                      {d.deskripsi || '-'}
                    </td>
                    <td className="p-2 sm:p-3 text-xs text-right">
                      {fmtQty(d.druk)}
                    </td>
                    <td className="p-2 sm:p-3 text-xs text-right">
                      {fmtQty(d.lp)}
                    </td>
                    <td className="p-2 sm:p-3 text-xs text-right font-bold text-red-600">
                      {fmtQty(d.total)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Table ── */}
      <div className="bg-white rounded-lg shadow-md border border-gray-200 overflow-hidden">
        <div className="bg-gradient-to-r from-violet-500 to-purple-600 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-white text-base sm:text-lg font-bold">
            Data Tambah Bahan {type === 'persiapan' ? 'Persiapan' : 'Pemakaian'}
          </h3>
          <span className="text-sm text-white bg-white bg-opacity-20 px-3 py-0.5 rounded-full font-semibold whitespace-nowrap">
            {rows.length} Record
          </span>
        </div>

        <div className="overflow-x-auto max-h-[650px] overflow-y-auto">
          <table
            className={`w-full text-xs sm:text-sm ${
              type === 'persiapan' ? 'min-w-[1400px]' : 'min-w-[1050px]'
            }`}
          >
            <thead className="bg-white sticky top-0 z-10">
              <tr className="text-left text-xs font-semibold text-gray-600">
                <th className="p-2 sm:p-3 whitespace-nowrap">No</th>
                <SortTh
                  label="No JO"
                  k="no_jo"
                  sort={sort}
                  onSort={handleSort}
                />
                <SortTh
                  label="Kertas"
                  k="nama_kertas"
                  sort={sort}
                  onSort={handleSort}
                />
                <SortTh
                  label="Qty Request"
                  k="qty_request"
                  sort={sort}
                  onSort={handleSort}
                />
                {type === 'persiapan' && (
                  <SortTh
                    label="Qty Pakai"
                    k="qty_pakai"
                    sort={sort}
                    onSort={handleSort}
                  />
                )}
                <SortTh
                  label="Defect"
                  k="defect"
                  sort={sort}
                  onSort={handleSort}
                />
                <SortTh
                  label="Tgl Request"
                  k="tgl_request"
                  sort={sort}
                  onSort={handleSort}
                />
                <SortTh
                  label="Tgl QC"
                  k="tgl_qc"
                  sort={sort}
                  onSort={handleSort}
                />
                <SortTh
                  label="Tgl Gudang"
                  k="tgl_gudang"
                  sort={sort}
                  onSort={handleSort}
                />
                {type === 'persiapan' && (
                  <>
                    <SortTh
                      label="Tgl Pakai"
                      k="tgl_pakai"
                      sort={sort}
                      onSort={handleSort}
                    />
                    <SortTh
                      label="Tgl QC Pemakaian"
                      k="tgl_qc_pemakaian"
                      sort={sort}
                      onSort={handleSort}
                    />
                  </>
                )}
                <th className="p-2 sm:p-3 whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {sortedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={colCount + 1}
                    className="p-8 text-center text-gray-500 text-sm"
                  >
                    Tidak ada data
                  </td>
                </tr>
              ) : (
                sortedRows.map((row: any, i: number) => {
                  const rowBg = row.status?.startsWith('reject')
                    ? 'bg-red-50'
                    : row.status === 'done'
                    ? 'bg-green-50'
                    : '';
                  const defs = getDefects(row, type);
                  return (
                    <tr
                      key={row.id}
                      className={`border-b hover:bg-blue-50 transition-colors ${rowBg}`}
                    >
                      <td className="p-2 sm:p-3 text-xs text-gray-500">
                        {i + 1}
                      </td>
                      <td className="p-2 sm:p-3 text-xs">
                        <span
                          onClick={() => setDetailId(row.id)}
                          className="text-violet-600 hover:text-violet-800 hover:underline font-bold whitespace-nowrap cursor-pointer block"
                        >
                          {row.no_jo || '-'}
                        </span>
                        <StatusBadge status={row.status_tiket} />
                      </td>
                      <td className="p-2 sm:p-3 text-xs max-w-[180px]">
                        {row.nama_kertas || '-'}
                      </td>
                      <td className="p-2 sm:p-3 text-xs whitespace-nowrap">
                        <div className="font-semibold text-blue-600">
                          Druk: {fmtQty(row.qty_tambah_bahan_druk)}
                        </div>
                        <div className="text-[10px] text-gray-500">
                          LP: {fmtQty(row.qty_tambah_bahan_lp)}
                        </div>
                        {type === 'pemakaian' && (
                          <div
                            className="text-[10px] font-semibold text-violet-700"
                            title={
                              Number(row.isi_mounting)
                                ? `Isi mounting: ${row.isi_mounting}`
                                : NO_MOUNTING_TITLE
                            }
                          >
                            Pcs: {fmtPcs(row.qty_pcs, row.isi_mounting)}
                          </div>
                        )}
                      </td>
                      {type === 'persiapan' && (
                        <td className="p-2 sm:p-3 text-xs whitespace-nowrap">
                          <div className="font-semibold text-indigo-600">
                            Druk: {fmtQty(row.qty_pakai_tambah_bahan_druk)}
                          </div>
                          <div className="text-[10px] text-gray-500">
                            LP: {fmtQty(row.qty_pakai_tambah_bahan_lp)}
                          </div>
                        </td>
                      )}
                      <td className="p-2 sm:p-3 text-xs">
                        {defs.length === 0 ? (
                          <span className="text-gray-400">-</span>
                        ) : (
                          <div className="space-y-1 min-w-[160px] max-h-24 overflow-y-auto">
                            {defs.map((d: any) => (
                              <div
                                key={d.id}
                                className="flex items-center justify-between gap-2 bg-red-50 border border-red-200 rounded px-2 py-0.5"
                                title={d.deskripsi}
                              >
                                <div>
                                  {' '}
                                  <span className="font-bold text-gray-800">
                                    {d.kode}{' '}
                                  </span>
                                  <span className="font-bold text-left text-gray-800">
                                    - {d.deskripsi}
                                  </span>
                                </div>

                                <span className="text-[10px] text-red-600 font-semibold whitespace-nowrap">
                                  D: {fmtQty(d.qty_tambah_bahan_druk)} · LP:{' '}
                                  {fmtQty(d.qty_tambah_bahan_lp)}
                                  {type === 'pemakaian' &&
                                    ` · Pcs: ${fmtPcs(
                                      d.qty_pcs,
                                      row.isi_mounting,
                                    )}`}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="p-2 sm:p-3 text-xs whitespace-nowrap">
                        {fmtDateTime(row.tgl_request)}
                      </td>
                      <td className="p-2 sm:p-3 text-xs whitespace-nowrap">
                        {fmtDateTime(row.tgl_qc)}
                      </td>
                      <td className="p-2 sm:p-3 text-xs whitespace-nowrap">
                        {fmtDateTime(row.tgl_gudang)}
                      </td>
                      {type === 'persiapan' && (
                        <>
                          <td className="p-2 sm:p-3 text-xs whitespace-nowrap">
                            {fmtDateTime(row.tgl_pakai)}
                          </td>
                          <td className="p-2 sm:p-3 text-xs whitespace-nowrap">
                            {fmtDateTime(row.tgl_qc_pemakaian)}
                          </td>
                        </>
                      )}
                      <td className="p-2 sm:p-3 text-xs">
                        <button
                          onClick={() => setDetailId(row.id)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-violet-600 hover:text-violet-800 hover:bg-violet-50 border border-violet-200 transition-colors"
                        >
                          Detail
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

function TambahBahanMonitoring() {
  const [tab, setTab] = useState<MainTab>('pemakaian');
  // detail dari tab Rekap (pakai modal detail pemakaian)
  const [rekapDetailId, setRekapDetailId] = useState<number | null>(null);

  const tabs: { key: MainTab; label: string }[] = [
    { key: 'pemakaian', label: 'Pemakaian' },
    // { key: 'persiapan', label: 'Persiapan' },
    { key: 'rekap', label: 'Rekap' },
  ];

  return (
    <main>
      <div className="bg-white rounded-lg shadow-md border border-gray-200 overflow-hidden mb-4">
        <div className="bg-gradient-to-r from-violet-500 to-purple-600 p-3 sm:p-4">
          <h2 className="text-white text-base sm:text-lg md:text-xl font-bold flex items-center">
            <svg
              className="w-5 h-5 sm:w-6 sm:h-6 mr-2 flex-shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 4v16m8-8H4"
              />
            </svg>
            Monitoring Tambah Bahan
          </h2>
        </div>
        <div className="flex border-b border-gray-200 bg-gray-50">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-6 py-3 text-sm font-semibold transition-colors border-b-2 -mb-px ${
                tab === t.key
                  ? 'border-violet-600 text-violet-700 bg-white'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* key={tab} → state filter/sort dipisah dan di-reset per tab */}
      {tab === 'rekap' ? (
        <>
          <RekapTambahBahan onOpenDetail={setRekapDetailId} />
          {rekapDetailId != null && (
            <DetailModal
              id={rekapDetailId}
              type="pemakaian"
              onClose={() => setRekapDetailId(null)}
            />
          )}
        </>
      ) : (
        <TambahBahanPanel key={tab} type={tab} />
      )}
    </main>
  );
}

export default TambahBahanMonitoring;
