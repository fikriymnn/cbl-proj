import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import {
  API,
  Badge,
  FilterField,
  PaginationBar,
  TableState,
  errorMessage,
  fetchAllPages,
  firstOfMonthIso,
  fmtAngka,
  fmtTanggal,
  fmtTanggalJam,
  inputCls,
  todayIso,
  useMesinOptions,
} from './sparepartShared';

/** Histori pergantian sparepart dari tiket MTC (OS2 & OS3). */

const ENDPOINT = `${API}/mtc/sparepart/historiPergantian`;
const LIMIT = 20;

interface Filters {
  idMesin: string;
  tipe: string;
  status: string;
  sumber: string;
  search: string;
  startDate: string;
  endDate: string;
}

const defaultFilters = (): Filters => ({
  idMesin: '',
  tipe: '',
  status: '',
  sumber: '',
  search: '',
  startDate: firstOfMonthIso(),
  endDate: todayIso(),
});

function toParams(f: Filters) {
  const hasRange = f.startDate && f.endDate; // API: keduanya harus diisi
  return {
    id_mesin: f.idMesin || undefined,
    tipe_perbaikan: f.tipe || undefined,
    status: f.status || undefined,
    sumber: f.sumber || undefined,
    search: f.search.trim() || undefined,
    start_date: hasRange ? f.startDate : undefined,
    end_date: hasRange ? f.endDate : undefined,
  };
}

// ─── Getter per baris (OS2 / OS3) ─────────────────────────────────────────────

const tiketOf = (r: any) => r.problem_sparepart ?? r.problem_sparepart_os3;
const prosesOf = (r: any) => r.proses_mtc ?? r.proses_mtc_os3;
const mesinOf = (r: any) =>
  r.master_sparepart?.mesin?.nama_mesin ?? tiketOf(r)?.mesin ?? '-';

const tipeLabel = (t?: string) => (t === 'service' ? 'Service' : 'Ganti');
const statusLabel = (s?: string) =>
  s === 'incoming' ? 'Menunggu QC' : s === 'done' ? 'Selesai' : s ?? '-';

// ─── Excel ────────────────────────────────────────────────────────────────────

function toExcelRow(r: any, i: number) {
  const tiket = tiketOf(r);
  const proses = prosesOf(r);
  return {
    No: i + 1,
    'Tgl Ganti': fmtTanggalJam(r.tgl_ganti),
    Status: statusLabel(r.status),
    Tipe: tipeLabel(r.tipe_perbaikan),
    Sumber: String(r.sumber ?? '').toUpperCase() || '-',
    Mesin: mesinOf(r),
    'Kode Sparepart': r.master_sparepart?.kode ?? '-',
    'Sparepart Lama': r.nama_sparepart_sebelumnya ?? '-',
    'Lokasi Lama': r.lokasi_sparepart_sebelumnya ?? '-',
    'Grade Lama': r.grade_sparepart_sebelumnya ?? '-',
    'Sparepart Baru': r.nama_sparepart_baru ?? '-',
    'Lokasi Baru': r.lokasi_sparepart_baru ?? '-',
    'Grade Baru': r.grade_sparepart_baru ?? '-',
    Qty: r.use_qty ?? 1,
    'Sisa Umur Saat Ini': r.master_sparepart?.sisa_umur ?? '-',
    'Umur Stok': r.stok_sparepart?.umur_sparepart ?? '-',
    'Kode Tiket': tiket?.kode_ticket ?? '-',
    'No JO': tiket?.no_jo ?? '-',
    Kendala: tiket?.nama_kendala ?? '-',
    'Bagian Mesin': tiket?.bagian_mesin ?? '-',
    Operator: tiket?.operator ?? '-',
    Teknisi: proses?.user_eksekutor?.nama ?? '-',
    QC: proses?.user_qc?.nama ?? '-',
    'Status QC': proses?.status_qc ?? '-',
  };
}

function exportExcel(rows: any[], f: Filters, namaMesin?: string) {
  const data = rows.map(toExcelRow);
  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = Object.keys(data[0]).map((k) => ({
    wch: k === 'No' ? 5 : /Sparepart|Kendala/.test(k) ? 32 : 16,
  }));
  ws['!autofilter'] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: data.length, c: Object.keys(data[0]).length - 1 },
    }),
  };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Histori Pergantian');

  const parts = ['Histori_Pergantian_Sparepart'];
  if (f.startDate && f.endDate) parts.push(`${f.startDate}_${f.endDate}`);
  if (namaMesin) parts.push(namaMesin.trim().replace(/\s+/g, '-'));
  XLSX.writeFile(wb, `${parts.join('_')}.xlsx`);
}

// ─── Component ────────────────────────────────────────────────────────────────

function HistoriPergantianSparepart() {
  const mesinList = useMesinOptions();
  const [draft, setDraft] = useState<Filters>(defaultFilters);
  const [applied, setApplied] = useState<Filters>(draft);
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState<any[]>([]);
  const [totalData, setTotalData] = useState(0);
  const [totalPage, setTotalPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState('');

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const res = await axios.get(ENDPOINT, {
        params: { ...toParams(applied), page, limit: LIMIT },
        withCredentials: true,
      });
      setRows(res.data?.data ?? []);
      setTotalData(res.data?.total_data ?? 0);
      setTotalPage(res.data?.total_page ?? 1);
    } catch (err) {
      console.error(err);
      setRows([]);
      setError(errorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }, [applied, page]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const set = (patch: Partial<Filters>) =>
    setDraft((p) => ({ ...p, ...patch }));
  const apply = () => {
    setPage(1);
    setApplied(draft);
  };
  const reset = () => {
    const f = defaultFilters();
    setDraft(f);
    setApplied(f);
    setPage(1);
  };

  async function handleExport() {
    setIsExporting(true);
    try {
      const all = await fetchAllPages<any>(ENDPOINT, toParams(applied));
      if (all.length === 0) {
        alert('Tidak ada data untuk diexport.');
        return;
      }
      const namaMesin = mesinList.find((m) => String(m.id) === applied.idMesin)
        ?.nama_mesin;
      exportExcel(all, applied, namaMesin);
    } catch (err) {
      alert(errorMessage(err));
    } finally {
      setIsExporting(false);
    }
  }

  const select = (
    value: string,
    onChange: (v: string) => void,
    options: [string, string][],
  ) => (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={inputCls}
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );

  return (
    <div className="space-y-4">
      {/* Filter */}
      <div className="rounded-md bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FilterField label="Mesin">
            {select(draft.idMesin, (v) => set({ idMesin: v }), [
              ['', 'Semua mesin'],
              ...mesinList.map(
                (m) => [String(m.id), m.nama_mesin] as [string, string],
              ),
            ])}
          </FilterField>
          <FilterField label="Tipe">
            {select(draft.tipe, (v) => set({ tipe: v }), [
              ['', 'Semua'],
              ['ganti', 'Ganti'],
              ['service', 'Service'],
            ])}
          </FilterField>
          <FilterField label="Status">
            {select(draft.status, (v) => set({ status: v }), [
              ['', 'Semua'],
              ['incoming', 'Menunggu QC'],
              ['done', 'Selesai'],
            ])}
          </FilterField>
          <FilterField label="Sumber">
            {select(draft.sumber, (v) => set({ sumber: v }), [
              ['', 'Semua'],
              ['os2', 'OS2'],
              ['os3', 'OS3'],
            ])}
          </FilterField>
          <FilterField label="Tgl Ganti Dari">
            <input
              type="date"
              value={draft.startDate}
              onChange={(e) => set({ startDate: e.target.value })}
              className={inputCls}
            />
          </FilterField>
          <FilterField label="Tgl Ganti Sampai">
            <input
              type="date"
              value={draft.endDate}
              onChange={(e) => set({ endDate: e.target.value })}
              className={inputCls}
            />
          </FilterField>
          <FilterField label="Cari Sparepart" className="sm:col-span-2">
            <input
              type="text"
              value={draft.search}
              onChange={(e) => set({ search: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && apply()}
              placeholder="Nama sparepart lama atau baru..."
              className={inputCls}
            />
          </FilterField>
        </div>
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button
            onClick={reset}
            className="rounded-md bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200"
          >
            Reset
          </button>
          <button
            onClick={apply}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Terapkan
          </button>
          <button
            onClick={handleExport}
            disabled={isExporting}
            className="rounded-md bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
          >
            {isExporting ? 'Menyiapkan...' : 'Export Excel'}
          </button>
        </div>
      </div>

      {/* Tabel */}
      <div className="overflow-hidden rounded-md bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-[1100px] w-full text-xs">
            <thead className="bg-gray-100 text-left text-gray-700">
              <tr>
                {[
                  'Tgl Ganti',
                  'Mesin',
                  'Sparepart',
                  'Lama → Baru',
                  'Tipe',
                  'Tiket',
                  'Teknisi',
                  'Status',
                ].map((h) => (
                  <th
                    key={h}
                    className="whitespace-nowrap px-3 py-3 font-semibold"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <TableState
                colSpan={8}
                isLoading={isLoading}
                error={error}
                empty={rows.length === 0}
              />
              {!isLoading &&
                !error &&
                rows.map((r) => {
                  const tiket = tiketOf(r);
                  const proses = prosesOf(r);
                  return (
                    <tr
                      key={r.id}
                      className="border-t align-top hover:bg-gray-50"
                    >
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {fmtTanggal(r.tgl_ganti)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-medium">
                        {mesinOf(r)}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-slate-800">
                          {r.master_sparepart?.nama_sparepart ??
                            r.nama_sparepart_sebelumnya ??
                            '-'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {r.master_sparepart?.kode ?? '-'}
                          {r.master_sparepart?.posisi_part
                            ? ` · ${r.master_sparepart.posisi_part}`
                            : ''}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="text-slate-700">
                          {r.nama_sparepart_sebelumnya ?? '-'}{' '}
                          <span className="text-slate-400">
                            ({r.grade_sparepart_sebelumnya ?? '-'})
                          </span>
                        </p>
                        <p className="font-medium text-slate-800">
                          → {r.nama_sparepart_baru ?? '-'}{' '}
                          <span className="text-slate-400">
                            ({r.grade_sparepart_baru ?? '-'})
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Umur stok:{' '}
                          {fmtAngka(r.stok_sparepart?.umur_sparepart)}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          tone={
                            r.tipe_perbaikan === 'service' ? 'amber' : 'blue'
                          }
                        >
                          {tipeLabel(r.tipe_perbaikan)}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="whitespace-nowrap font-medium">
                          {tiket?.kode_ticket ?? '-'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {String(r.sumber ?? '').toUpperCase()}
                          {tiket?.no_jo ? ` · ${tiket.no_jo}` : ''}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {proses?.user_eksekutor?.nama ?? '-'}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          tone={r.status === 'incoming' ? 'amber' : 'green'}
                        >
                          {statusLabel(r.status)}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={page}
          totalPage={totalPage}
          totalData={totalData}
          onChange={setPage}
        />
      </div>
    </div>
  );
}

export default HistoriPergantianSparepart;
