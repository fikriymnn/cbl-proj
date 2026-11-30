import React, { useEffect, useState } from 'react';
import axios from 'axios';
import Select from 'react-select';
import { useNavigate } from 'react-router-dom';
import {
  ABSEN_INOUT_URL,
  ACTION_LABEL,
  CHECKTYPE_LABEL,
  absenErrorMsg,
  formatCheckTimeUTC,
  formatLocalDateTime,
  isLoginError,
} from './absenInOutHelpers';

const LIMIT = 20;

const ACTION_BADGE: Record<string, string> = {
  add: 'bg-emerald-100 text-emerald-700',
  update: 'bg-blue-100 text-blue-700',
  delete: 'bg-red-100 text-red-700',
};

interface LogAbsenInOutProps {
  /** Kalau diisi, log dikunci ke karyawan ini (dibuka dari baris absen). */
  idKaryawan?: number;
  namaKaryawan?: string;
}

/**
 * Riwayat perubahan absen checkin/checkout (GET /hr/absensiInOut/log).
 */
function LogAbsenInOut({ idKaryawan, namaKaryawan }: LogAbsenInOutProps) {
  const navigate = useNavigate();
  const lockedKaryawan = idKaryawan != null;

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [logs, setLogs] = useState<any[]>([]);
  const [totalPage, setTotalPage] = useState(1);
  const [page, setPage] = useState(1);

  const [options, setOptions] = useState<any[]>([]);
  const [filterKaryawan, setFilterKaryawan] = useState<any>(null);
  const [filterAction, setFilterAction] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  // filter yang sudah diterapkan (dipakai saat fetch / ganti halaman)
  const [applied, setApplied] = useState<{
    id_karyawan?: number;
    action?: string;
    startDate?: string;
    endDate?: string;
  }>({});

  useEffect(() => {
    if (!lockedKaryawan) getMasterUser();
  }, []);

  useEffect(() => {
    getLog();
  }, [page, applied]);

  async function getMasterUser() {
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_API_LINK}/hr/karyawan`,
        { params: { is_active: true }, withCredentials: true },
      );
      setOptions(
        (res.data.data ?? []).map((item: any) => ({
          value: item.userid,
          label: `${item.biodata_karyawan?.[0]?.nik ?? '-'} - ${item.name}`,
        })),
      );
    } catch (err) {
      console.log(err);
    }
  }

  async function getLog() {
    setIsLoading(true);
    setError('');
    try {
      const res = await axios.get(`${ABSEN_INOUT_URL}/log`, {
        params: {
          id_karyawan: lockedKaryawan ? idKaryawan : applied.id_karyawan,
          action: applied.action || undefined,
          startDate: applied.startDate || undefined,
          endDate: applied.endDate || undefined,
          page,
          limit: LIMIT,
        },
        withCredentials: true,
      });
      setLogs(res.data.data ?? []);
      setTotalPage(res.data.total_page ?? 1);
    } catch (err: any) {
      setLogs([]);
      setError(absenErrorMsg(err, 'Gagal memuat riwayat'));
      if (isLoginError(err)) {
        alert('Sesi login habis, silakan login ulang');
        navigate('/auth/signin');
      }
    } finally {
      setIsLoading(false);
    }
  }

  function applyFilter() {
    if ((startDate && !endDate) || (!startDate && endDate)) {
      setError('Tanggal dari dan sampai harus diisi keduanya');
      return;
    }
    if (startDate && endDate && startDate > endDate) {
      setError('Tanggal dari tidak boleh lebih besar dari tanggal sampai');
      return;
    }
    setPage(1);
    setApplied({
      id_karyawan: filterKaryawan?.value,
      action: filterAction,
      startDate,
      endDate,
    });
  }

  function resetFilter() {
    setFilterKaryawan(null);
    setFilterAction('');
    setStartDate('');
    setEndDate('');
    setPage(1);
    setApplied({});
  }

  const renderCheck = (
    time: any,
    type: any,
    compareTime?: any,
    compareType?: any,
  ) => {
    if (!time && type == null) return <span className="text-slate-300">—</span>;
    const timeChanged = compareTime !== undefined && compareTime !== time;
    const typeChanged = compareType !== undefined && compareType !== type;
    return (
      <div className="flex flex-col gap-0.5">
        <span
          className={
            timeChanged ? 'font-semibold text-amber-700 bg-amber-50 px-1 rounded w-fit' : ''
          }
        >
          {formatCheckTimeUTC(time)}
        </span>
        <span
          className={`text-xs w-fit ${
            typeChanged
              ? 'font-semibold text-amber-700 bg-amber-50 px-1 rounded'
              : 'text-slate-500'
          }`}
        >
          {CHECKTYPE_LABEL[String(type)] ?? type ?? '-'}
        </span>
      </div>
    );
  };

  return (
    <div className="bg-white rounded-xl shadow-lg border border-slate-200">
      {/* Filter */}
      <div className="p-4 border-b border-slate-200">
        {lockedKaryawan ? (
          <div className="text-sm text-slate-600 mb-3">
            Riwayat perubahan absen untuk{' '}
            <span className="font-semibold text-slate-800">
              {namaKaryawan ?? `ID ${idKaryawan}`}
            </span>
          </div>
        ) : (
          <h3 className="text-sm font-semibold text-slate-700 mb-3">
            Riwayat Perubahan Absen
          </h3>
        )}
        <div className="flex flex-wrap items-end gap-3">
          {!lockedKaryawan && (
            <div className="flex flex-col gap-1 min-w-[260px]">
              <label className="text-xs font-semibold text-slate-500">
                Karyawan
              </label>
              <Select
                placeholder="Semua karyawan"
                options={options}
                value={filterKaryawan}
                onChange={(v: any) => setFilterKaryawan(v)}
                isClearable
              />
            </div>
          )}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-500">
              Action
            </label>
            <select
              value={filterAction}
              onChange={(e) => setFilterAction(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
            >
              <option value="">Semua</option>
              {Object.entries(ACTION_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-500">
              Tanggal Action Dari
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-500">
              Sampai
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <button
            onClick={applyFilter}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg"
          >
            Tampilkan
          </button>
          <button
            onClick={resetFilter}
            className="px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg"
          >
            Reset
          </button>
        </div>
        {error && (
          <div className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </div>
        )}
      </div>

      {/* Tabel */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-700 text-white">
            <tr>
              {[
                'No',
                'Waktu Action',
                'User',
                'Action',
                'Karyawan',
                'Data Lama',
                'Data Baru',
                'Catatan',
              ].map((h) => (
                <th
                  key={h}
                  className="px-4 py-3 text-left font-semibold whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="text-center py-10 text-slate-400">
                  Memuat…
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={8} className="text-center py-10 text-slate-400">
                  Belum ada riwayat perubahan
                </td>
              </tr>
            ) : (
              logs.map((log: any, i: number) => {
                const isUpdate = log.action === 'update';
                const namaUser = log.nama_user ?? log.user?.nama ?? '-';
                const namaUserSekarang = log.user?.nama;
                return (
                  <tr key={log.id ?? i} className="hover:bg-slate-50 align-top">
                    <td className="px-4 py-3 text-slate-500">
                      {(page - 1) * LIMIT + i + 1}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatLocalDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">
                        {namaUser}
                      </div>
                      {namaUserSekarang && namaUserSekarang !== namaUser && (
                        <div className="text-xs text-slate-400">
                          sekarang: {namaUserSekarang}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          ACTION_BADGE[log.action] ??
                          'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {ACTION_LABEL[log.action] ?? log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {log.karyawan?.name ?? `ID ${log.userid}`}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {renderCheck(log.checktime_lama, log.checktype_lama)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {isUpdate
                        ? renderCheck(
                            log.checktime_baru,
                            log.checktype_baru,
                            log.checktime_lama,
                            log.checktype_lama,
                          )
                        : renderCheck(log.checktime_baru, log.checktype_baru)}
                    </td>
                    <td className="px-4 py-3 text-slate-700 min-w-[200px] whitespace-pre-wrap">
                      {log.note || '-'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Paginasi */}
      {totalPage > 1 && (
        <div className="flex items-center justify-center gap-3 py-4 border-t border-slate-200">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1 || isLoading}
            className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm disabled:opacity-40"
          >
            ‹ Sebelumnya
          </button>
          <span className="text-sm text-slate-600">
            Halaman {page} dari {totalPage}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPage, p + 1))}
            disabled={page === totalPage || isLoading}
            className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm disabled:opacity-40"
          >
            Berikutnya ›
          </button>
        </div>
      )}
    </div>
  );
}

export default LogAbsenInOut;
