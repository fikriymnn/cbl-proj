import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import {
  API,
  Badge,
  FilterField,
  PaginationBar,
  TableState,
  errorMessage,
  firstOfMonthIso,
  fmtAngka,
  fmtTanggalJam,
  inputCls,
  todayIso,
  useMesinOptions,
} from './sparepartShared';

/**
 * Log pengurangan umur sparepart (otomatis dari finish LKH). Satu log berlaku
 * untuk semua sparepart (selain service) di satu mesin maintenance.
 */

const ENDPOINT = `${API}/mtc/kurangUmurSparepart/log`;
const LIMIT = 20;

interface Filters {
  idMesin: string;
  sumber: string;
  search: string;
  startDate: string;
  endDate: string;
}

const defaultFilters = (): Filters => ({
  idMesin: '',
  sumber: '',
  search: '',
  startDate: firstOfMonthIso(),
  endDate: todayIso(),
});

function toParams(f: Filters) {
  const hasRange = f.startDate && f.endDate;
  return {
    id_mesin: f.idMesin || undefined,
    sumber: f.sumber || undefined,
    search: f.search.trim() || undefined,
    start_date: hasRange ? f.startDate : undefined,
    end_date: hasRange ? f.endDate : undefined,
  };
}

type JenisLog = 'lkh' | 'koreksi' | 'lama';
function jenisLog(r: any): JenisLog {
  if (r.sumber === 'lama') return 'lama';
  return Number(r.jumlah_dikurangi) < 0 ? 'koreksi' : 'lkh';
}

/** Positif = umur dikurangi (−), negatif = umur dikembalikan (+). */
function JumlahCell({ value }: { value: number }) {
  const v = Number(value || 0);
  return (
    <span className={`font-bold ${v < 0 ? 'text-green-700' : 'text-red-600'}`}>
      {v < 0 ? '+' : '−'}
      {fmtAngka(Math.abs(v))}
    </span>
  );
}

function LogKurangUmurSparepart() {
  const mesinList = useMesinOptions();
  const [draft, setDraft] = useState<Filters>(defaultFilters);
  const [applied, setApplied] = useState<Filters>(draft);
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState<any[]>([]);
  const [totalData, setTotalData] = useState(0);
  const [totalPage, setTotalPage] = useState(1);
  const [totalDikurangi, setTotalDikurangi] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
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
      setTotalDikurangi(Number(res.data?.total_dikurangi ?? 0));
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

  return (
    <div className="space-y-4">
      <div className="rounded-md bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <FilterField label="Mesin Maintenance">
            <select
              value={draft.idMesin}
              onChange={(e) => set({ idMesin: e.target.value })}
              className={inputCls}
            >
              <option value="">Semua mesin</option>
              {mesinList.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nama_mesin}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="Sumber">
            <select
              value={draft.sumber}
              onChange={(e) => set({ sumber: e.target.value })}
              className={inputCls}
            >
              <option value="">Semua</option>
              <option value="lkh">Finish LKH</option>
              <option value="lama">Manual (lama)</option>
            </select>
          </FilterField>
          <FilterField label="Dari">
            <input
              type="date"
              value={draft.startDate}
              onChange={(e) => set({ startDate: e.target.value })}
              className={inputCls}
            />
          </FilterField>
          <FilterField label="Sampai">
            <input
              type="date"
              value={draft.endDate}
              onChange={(e) => set({ endDate: e.target.value })}
              className={inputCls}
            />
          </FilterField>
          <FilterField label="Cari No JO">
            <input
              type="text"
              value={draft.search}
              onChange={(e) => set({ search: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && apply()}
              placeholder="mis. 2612"
              className={inputCls}
            />
          </FilterField>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-600">
            Total dikurangi (sesuai filter):{' '}
            <b className="text-slate-900">{fmtAngka(totalDikurangi)}</b>
          </p>
          <div className="flex gap-2">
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
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-md bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-[1000px] w-full text-xs">
            <thead className="bg-gray-100 text-left text-gray-700">
              <tr>
                <th className="px-3 py-3 font-semibold">Waktu</th>
                <th className="px-3 py-3 font-semibold">Mesin MTC</th>
                <th className="px-3 py-3 font-semibold">Mesin Produksi</th>
                <th className="px-3 py-3 font-semibold">No JO</th>
                <th className="px-3 py-3 font-semibold">Tahapan</th>
                <th className="px-3 py-3 font-semibold">Operator</th>
                <th className="px-3 py-3 text-right font-semibold">
                  Baik / RS / RT
                </th>
                <th className="px-3 py-3 text-right font-semibold">Umur</th>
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
                  const jenis = jenisLog(r);
                  const lkh = r.produksi_lkh;
                  const hasQty = r.baik != null;
                  return (
                    <tr key={r.id} className="border-t hover:bg-gray-50">
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {fmtTanggalJam(r.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-medium">
                        {r.mesin?.nama_mesin ?? '-'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {r.mesin_tahapan?.nama_mesin ?? '-'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {r.no_jo ?? lkh?.no_jo ?? '-'}
                      </td>
                      <td className="px-3 py-2.5">
                        {lkh?.tahapan?.nama_tahapan ?? '-'}
                      </td>
                      <td className="px-3 py-2.5">
                        {lkh?.operator?.nama ?? '-'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        {hasQty
                          ? `${fmtAngka(r.baik)} / ${fmtAngka(
                              r.rusak_sebagian,
                            )} / ${fmtAngka(r.rusak_total)}`
                          : '-'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {jenis === 'koreksi' && (
                            <Badge tone="green">Koreksi</Badge>
                          )}
                          {jenis === 'lama' && (
                            <Badge tone="slate">Manual (lama)</Badge>
                          )}
                          <JumlahCell value={r.jumlah_dikurangi} />
                        </div>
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

export default LogKurangUmurSparepart;
