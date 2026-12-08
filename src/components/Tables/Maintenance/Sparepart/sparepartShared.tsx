import { useEffect, useState } from 'react';
import axios from 'axios';
import Pagination from '@mui/material/Pagination';

// Komponen & helper bersama untuk tab histori / log di monitoring sparepart.

export const API = import.meta.env.VITE_API_LINK;

export interface MesinOption {
  id: number;
  nama_mesin: string;
}

/** Daftar mesin maintenance untuk filter (GET /master/mesin, array langsung). */
export function useMesinOptions() {
  const [list, setList] = useState<MesinOption[]>([]);
  useEffect(() => {
    axios
      .get(`${API}/master/mesin`, { withCredentials: true })
      .then((res) =>
        setList(Array.isArray(res.data) ? res.data : res.data?.data ?? []),
      )
      .catch(console.error);
  }, []);
  return list;
}

export function errorMessage(err: unknown) {
  const e = err as {
    response?: { data?: { msg?: string; message?: string } };
  };
  return (
    e?.response?.data?.msg ?? e?.response?.data?.message ?? 'Gagal memuat data.'
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

export function fmtTanggal(v?: string | null) {
  if (!v) return '-';
  const d = new Date(v);
  if (isNaN(d.getTime())) return '-';
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
}

export function fmtTanggalJam(v?: string | null) {
  if (!v) return '-';
  const d = new Date(v);
  if (isNaN(d.getTime())) return '-';
  return `${fmtTanggal(v)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const fmtAngka = (v?: number | null) =>
  v == null ? '-' : Number(v).toLocaleString('id-ID');

export function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function firstOfMonthIso() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}

/** Ambil semua halaman (limit 200) untuk export. */
export async function fetchAllPages<T>(
  url: string,
  params: Record<string, unknown>,
): Promise<T[]> {
  const all: T[] = [];
  let page = 1;
  let totalPage = 1;
  do {
    const res = await axios.get(url, {
      params: { ...params, page, limit: 200 },
      withCredentials: true,
    });
    all.push(...(res.data?.data ?? []));
    totalPage = res.data?.total_page ?? 1;
    page++;
  } while (page <= totalPage);
  return all;
}

// ─── UI ───────────────────────────────────────────────────────────────────────

export const inputCls =
  'w-full rounded-md border border-slate-200 bg-[#EEF5FF] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400';

export function FilterField({
  label,
  children,
  className = '',
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="mb-1 block text-xs font-medium text-slate-600">
        {label}
      </label>
      {children}
    </div>
  );
}

export function Badge({
  tone,
  children,
}: {
  tone: 'blue' | 'amber' | 'green' | 'slate' | 'red' | 'violet';
  children: React.ReactNode;
}) {
  const cls = {
    blue: 'bg-blue-100 text-blue-700',
    amber: 'bg-amber-100 text-amber-800',
    green: 'bg-green-100 text-green-700',
    slate: 'bg-slate-100 text-slate-600',
    red: 'bg-red-100 text-red-700',
    violet: 'bg-violet-100 text-violet-700',
  }[tone];
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}
    >
      {children}
    </span>
  );
}

export function TableState({
  colSpan,
  isLoading,
  error,
  empty,
}: {
  colSpan: number;
  isLoading: boolean;
  error: string;
  empty: boolean;
}) {
  if (!isLoading && !error && !empty) return null;
  return (
    <tr>
      <td
        colSpan={colSpan}
        className={`py-10 text-center text-sm ${
          error ? 'text-red-600' : 'text-slate-500'
        }`}
      >
        {isLoading ? 'Memuat data...' : error || 'Tidak ada data.'}
      </td>
    </tr>
  );
}

export function PaginationBar({
  page,
  totalPage,
  totalData,
  onChange,
}: {
  page: number;
  totalPage: number;
  totalData: number;
  onChange: (page: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3">
      <span className="text-xs text-slate-500">{fmtAngka(totalData)} data</span>
      <Pagination
        count={Math.max(totalPage, 1)}
        page={page}
        color="primary"
        size="small"
        onChange={(_, p) => onChange(p)}
      />
    </div>
  );
}

// ─── Pagination client-side (data sudah dimuat semua dari backend) ───────────

export const PAGE_LIMITS = [10, 25, 50, 100];

/**
 * Potong `items` per halaman. Halaman kembali ke 1 saat `resetKey`
 * (mis. kata kunci pencarian) atau limit berubah.
 */
export function useClientPagination<T>(
  items: T[] | null | undefined,
  resetKey?: unknown,
  initialLimit = 10,
) {
  const [page, setPage] = useState(1);
  const [limit, setLimitState] = useState(initialLimit);
  const list = items ?? [];
  const totalData = list.length;
  const totalPage = Math.max(1, Math.ceil(totalData / limit));

  useEffect(() => setPage(1), [resetKey]);
  // Jaga halaman tetap valid saat jumlah data berkurang.
  useEffect(() => {
    if (page > totalPage) setPage(totalPage);
  }, [page, totalPage]);

  const offset = (Math.min(page, totalPage) - 1) * limit;
  const setLimit = (n: number) => {
    setLimitState(n);
    setPage(1);
  };

  return {
    page: Math.min(page, totalPage),
    setPage,
    limit,
    setLimit,
    offset,
    totalPage,
    totalData,
    pageItems: list.slice(offset, offset + limit),
  };
}

export function PaginationLimitBar({
  page,
  totalPage,
  totalData,
  limit,
  offset,
  onPageChange,
  onLimitChange,
}: {
  page: number;
  totalPage: number;
  totalData: number;
  limit: number;
  offset: number;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
}) {
  const from = totalData === 0 ? 0 : offset + 1;
  const to = Math.min(offset + limit, totalData);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs text-slate-500">Baris per halaman:</span>
        <div className="flex gap-1">
          {PAGE_LIMITS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onLimitChange(n)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                limit === n
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">
          {fmtAngka(from)}–{fmtAngka(to)} dari {fmtAngka(totalData)} data
        </span>
      </div>
      <Pagination
        count={totalPage}
        page={page}
        color="primary"
        size="small"
        onChange={(_, p) => onPageChange(p)}
      />
    </div>
  );
}
