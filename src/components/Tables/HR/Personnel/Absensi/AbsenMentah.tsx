import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Loading from '../../../../Loading';
import ModalKosonganSmall from '../../../../Modals/ModalKosonganSmall';
import Select from 'react-select';
import LogAbsenInOut from './LogAbsenInOut';
import {
  ABSEN_INOUT_URL,
  CHECKTYPE_LABEL,
  absenErrorMsg,
  formatCheckTimeUTC,
  isLoginError,
} from './absenInOutHelpers';

type NoteAction = 'add' | 'update' | 'delete';

interface PendingAction {
  action: NoteAction;
  /** Ringkasan data yang ditampilkan di modal catatan */
  summary: { label: string; value: string }[];
  /** Body request tanpa note */
  payload: any;
  onSuccess: () => void;
}

const NOTE_ACTION_TEXT: Record<
  NoteAction,
  { title: string; button: string; color: string }
> = {
  add: {
    title: 'Konfirmasi Tambah Absen',
    button: 'Tambah',
    color: 'bg-emerald-600 hover:bg-emerald-700',
  },
  update: {
    title: 'Konfirmasi Ubah Absen',
    button: 'Simpan Perubahan',
    color: 'bg-blue-600 hover:bg-blue-700',
  },
  delete: {
    title: 'Konfirmasi Hapus Absen',
    button: 'Hapus',
    color: 'bg-red-600 hover:bg-red-700',
  },
};

/** Modal catatan wajib sebelum tambah / ubah / hapus. */
function NoteConfirmModal({
  pending,
  isLoading,
  error,
  onConfirm,
  onClose,
}: {
  pending: PendingAction;
  isLoading: boolean;
  error: string;
  onConfirm: (note: string) => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState('');
  const text = NOTE_ACTION_TEXT[pending.action];
  const noteValid = note.trim().length > 0;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={() => !isLoading && onClose()}
      />
      <div className="relative w-full max-w-md bg-white rounded-xl shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-slate-800">{text.title}</h3>
          <button
            onClick={onClose}
            disabled={isLoading}
            className="text-slate-400 hover:text-slate-700 text-xl leading-none"
          >
            ×
          </button>
        </div>
        <div className="px-5 py-4 space-y-4">
          <div className="bg-slate-50 rounded-lg p-3 space-y-1">
            {pending.summary.map((s) => (
              <div key={s.label} className="flex justify-between gap-3 text-sm">
                <span className="text-slate-500">{s.label}</span>
                <span className="font-medium text-slate-800 text-right">
                  {s.value}
                </span>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-slate-700">
              Catatan <span className="text-red-500">*</span>
            </label>
            <textarea
              autoFocus
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="cth: Lupa absen pulang, konfirmasi dari atasan"
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            <p className="text-xs text-slate-400">
              Catatan akan tersimpan di riwayat perubahan absen.
            </p>
          </div>
          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
        </div>
        <div className="px-5 py-4 border-t border-slate-200 flex gap-2">
          <button
            onClick={onClose}
            disabled={isLoading}
            className="flex-1 px-4 py-2.5 border border-slate-300 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            onClick={() => onConfirm(note.trim())}
            disabled={!noteValid || isLoading}
            className={`flex-1 px-4 py-2.5 text-white text-sm font-semibold rounded-lg transition-colors disabled:bg-slate-400 disabled:cursor-not-allowed ${text.color}`}
          >
            {isLoading ? 'Memproses…' : text.button}
          </button>
        </div>
      </div>
    </div>
  );
}

/** "8:5" / "8:5:3" -> "08:05:00" / "08:05:03" (detik dipertahankan) */
const normalizeJam = (jam: string): string => {
  const [h = '0', m = '0', s = '0'] = String(jam).split(':');
  return [h, m, s].map((v) => v.padStart(2, '0')).join(':');
};

function TableAbsenMentah() {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [pendingError, setPendingError] = useState('');
  const [logKaryawan, setLogKaryawan] = useState<{
    id: number;
    nama: string;
  } | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const kosong: any = [];
  const [options, setOptions] = useState([]);
  const [absen, setabsen] = useState<any>();

  const today = new Date();

  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0'); // Months are 0-based
  const day = String(today.getDate()).padStart(2, '0');

  const formattedDate = `${year}-${month}-${day}`;
  const handleResize = () => {
    setIsMobile(window.innerWidth < 768); // Adjust the breakpoint as needed
  };
  useEffect(() => {
    handleResize();

    // Event listener for window resize
    window.addEventListener('resize', handleResize);

    // Cleanup on component unmount
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const [typeCheck, setTypeCheck] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const filteredAbsen = absen?.filter((data: any) =>
    data.nama.toLowerCase().includes(searchQuery.toLowerCase()),
  );
  useEffect(() => {
    getMasterUser();
    getabsen(formattedDate, formattedDate);
  }, []);

  // Initialize with today's date
  const [dateFrom, setDateFrom] = useState<any>(formattedDate);
  const [dateTo, setDateTo] = useState<any>(formattedDate);

  async function getabsen(dateFrom1: any, dateTo1: any) {
    const url = `${import.meta.env.VITE_API_LINK}/hr/absensiInOut`;
    try {
      setIsLoading(true);
      const res = await axios.get(url, {
        params: {
          startDate: dateFrom1,
          endDate: dateTo1,
        },
        withCredentials: true,
      });
      setIsLoading(false);
      setabsen(res.data.data);
      console.log(res.data);
    } catch (error: any) {
      setIsLoading(false);
      console.log(error);
    }
  }

  const [tglNew, settglNew] = useState<any>(null);
  const [hoursNew, setHoursNew] = useState<any>(null);

  // ── Kirim request tambah / ubah / hapus setelah catatan diisi ─────────────
  async function confirmPending(note: string) {
    if (!pending) return;
    setIsLoading(true);
    setPendingError('');
    try {
      const body = { ...pending.payload, note };
      if (pending.action === 'add') {
        await axios.post(ABSEN_INOUT_URL, body, { withCredentials: true });
      } else if (pending.action === 'update') {
        await axios.put(ABSEN_INOUT_URL, body, { withCredentials: true });
      } else {
        await axios.delete(ABSEN_INOUT_URL, {
          data: body,
          withCredentials: true,
        });
      }
      const done = pending.onSuccess;
      setPending(null);
      done();
      getabsen(dateFrom, dateTo);
    } catch (error: any) {
      // Gagal: modal tetap terbuka, tampilkan msg dari backend
      setPendingError(absenErrorMsg(error, 'Gagal menyimpan data absen'));
      if (isLoginError(error)) {
        alert('Sesi login habis, silakan login ulang');
        navigate('/auth/signin');
      }
    } finally {
      setIsLoading(false);
    }
  }

  function openPending(p: PendingAction) {
    setPendingError('');
    setPending(p);
  }

  function putAbsen(data: any, index: any) {
    if (!tglNewEdit || !hoursNewEdit) {
      alert('Tanggal dan jam baru wajib diisi');
      return;
    }
    if (typeCheckEdit !== 0 && typeCheckEdit !== 1) {
      alert('Pilih tipe check');
      return;
    }
    const jamBaru = normalizeJam(hoursNewEdit);
    const waktuBerubah =
      tglNewEdit !== editAwal?.date || jamBaru !== editAwal?.jam;
    const tipeBerubah = typeCheckEdit !== editAwal?.type;
    if (!waktuBerubah && !tipeBerubah) {
      alert('Tidak ada data yang diubah');
      return;
    }
    openPending({
      action: 'update',
      summary: [
        { label: 'Karyawan', value: data.nama },
        {
          label: 'Data lama',
          value: `${formatCheckTimeUTC(data.checkTime)} (${data.checkType})`,
        },
        {
          label: 'Data baru',
          value: `${tglNewEdit} ${jamBaru} (${
            CHECKTYPE_LABEL[String(typeCheckEdit)]
          })`,
        },
      ],
      payload: {
        id_karyawan: data.userid,
        // checktime persis dari GET, jangan diubah formatnya
        checktime: data.checkTime,
        // Hanya kirim yang berubah supaya jam asli (beserta detik) tetap
        ...(waktuBerubah ? { date: tglNewEdit, jam: jamBaru } : {}),
        ...(tipeBerubah ? { type_check: String(typeCheckEdit) } : {}),
      },
      onSuccess: () => closeEdit(index),
    });
  }
  const [hoursNewEdit, setHoursNewEdit] = useState<any>(null);
  const [typeCheckEdit, setTypeCheckEdit] = useState<any>(null);

  const [showEdit, setShowEdit] = useState<any>([]);
  // Nilai awal form edit, untuk mengirim hanya bagian yang berubah
  const [editAwal, setEditAwal] = useState<any>(null);
  const openEdit = (i: any, date: any, hour: any, checkType: string) => {
    setEditAwal({ date, jam: hour, type: checkType === 'Masuk' ? 0 : 1 });
    const onchangeVal = [...showEdit];
    onchangeVal[i] = true; // Show popup for the selected index
    // Set based on actual data from API
    setTypeCheckEdit(checkType === 'Masuk' ? 0 : 1);
    setShowEdit(onchangeVal);
    console.log(hour, date, checkType);
    setHoursNewEdit(hour);
    settglNewEdit(date);
  };

  const closeEdit = (i: any) => {
    const onchangeVal: any = [...showEdit];
    onchangeVal[i] = false;
    setTypeCheckEdit(null);
    setShowEdit(onchangeVal);
  };
  const handleTypeCheckChange = (value: any) => {
    setTypeCheckEdit(parseInt(value)); // Update typeCheck to the selected value
  };
  const [userList, setUserList] = useState<any>();
  const [idKaryawan, setIdKaryawan] = useState<any>();
  const [tglNewEdit, settglNewEdit] = useState<any>(null);

  function postAbsen() {
    if (!idKaryawan || !tglNew || !hoursNew || typeCheck == null) {
      alert('Karyawan, tanggal, jam, dan tipe check wajib diisi');
      return;
    }
    const namaKaryawan =
      userList?.find((u: any) => u.userid == idKaryawan)?.name ??
      `ID ${idKaryawan}`;
    openPending({
      action: 'add',
      summary: [
        { label: 'Karyawan', value: namaKaryawan },
        { label: 'Tanggal & jam', value: `${tglNew} ${hoursNew}` },
        { label: 'Tipe', value: CHECKTYPE_LABEL[String(typeCheck)] },
      ],
      payload: {
        id_karyawan: idKaryawan,
        date: tglNew,
        jam: hoursNew,
        type_check: String(typeCheck),
      },
      onSuccess: () => {
        closeModalHistory();
        setIdKaryawan(undefined);
        settglNew(null);
        setHoursNew(null);
        setTypeCheck(null);
        alert('Absen Manual Berhasil Ditambah');
      },
    });
  }

  function hapusAbsen(data: any) {
    openPending({
      action: 'delete',
      summary: [
        { label: 'Karyawan', value: data.nama },
        {
          label: 'Data',
          value: `${formatCheckTimeUTC(data.checkTime)} (${data.checkType})`,
        },
      ],
      payload: {
        id_karyawan: data.userid,
        checktime: data.checkTime,
      },
      onSuccess: () => {},
    });
  }
  async function getMasterUser() {
    const url = `${import.meta.env.VITE_API_LINK}/hr/karyawan`;
    try {
      const res = await axios.get(url, {
        params: {
          is_active: true,
        },
        withCredentials: true,
      });

      setUserList(res.data.data);
      //console
      setOptions(
        res.data.data.map((item: any) => {
          const latestBagianMesin =
            item.biodata_karyawan[0]?.bagian_mesin_karyawan?.slice(-1)[0]
              ?.nama_bagian_mesin || '';

          return {
            value: item.userid,
            label: `${item.biodata_karyawan[0]?.nik} - ${item.name} - ${item.biodata_karyawan[0]?.jabatan?.nama_jabatan} - ${latestBagianMesin}`,
          };
        }),
      );
    } catch (error: any) {
      console.log(error);
    }
  }
  const handleChangePointDepatment = (selected: any) => {
    const { value } = selected;
    const filteredData = userList.find(
      (item: any) => item.userid == value,
      // item.id.includes(parseInt(value));
    );

    console.log(filteredData?.userid);

    setIdKaryawan(filteredData?.userid);
  };
  const [showHistory, setShowHistory] = useState(false);
  const openModalHistory = () => setShowHistory(true);
  const closeModalHistory = () => setShowHistory(false);

  return (
    <>
      {!isMobile && (
        <main className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 ">
          {isLoading && <Loading />}

          {/* Filter Controls Card */}
          <div className="bg-white rounded-xl shadow-lg mb-6 border border-slate-200">
            <div className="p-6">
              <div className="grid grid-cols-12 gap-6 items-end">
                {/* Date Range Selection */}
                <div className="col-span-4">
                  <h3 className="text-sm font-semibold text-slate-700 mb-3">
                    Date Range
                  </h3>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <label className="text-sm font-medium text-slate-600 w-20">
                        From:
                      </label>
                      <input
                        className="flex-1 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                        type="date"
                        value={dateFrom}
                        onChange={(e) => {
                          setDateFrom(e.target.value);
                          console.log(e.target.value);
                        }}
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="text-sm font-medium text-slate-600 w-20">
                        To:
                      </label>
                      <input
                        className="flex-1 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                        type="date"
                        value={dateTo}
                        onChange={(e) => setDateTo(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="col-span-3 flex flex-col gap-3">
                  {dateFrom == null || dateTo == null ? (
                    <button className="px-6 py-2.5 bg-red-500 text-white font-medium rounded-lg cursor-not-allowed opacity-60">
                      Select Date First
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        getabsen(dateFrom, dateTo);
                      }}
                      className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors shadow-sm"
                    >
                      Show Results
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setDateFrom(formattedDate);
                      setDateTo(formattedDate);
                      getabsen(formattedDate, formattedDate);
                    }}
                    className="px-6 py-2.5 bg-slate-600 hover:bg-slate-700 text-white font-medium rounded-lg transition-colors shadow-sm"
                  >
                    Today's Data
                  </button>
                </div>

                {/* Search Input */}
                <div className="col-span-3">
                  <label className="text-sm font-semibold text-slate-700 mb-2 block">
                    Search Employee
                  </label>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Type employee name..."
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                  />
                </div>

                {/* Add Manual Button */}
                <div className="col-span-2">
                  <button
                    onClick={() => openModalHistory()}
                    className="w-full px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg transition-colors shadow-sm"
                  >
                    + Add Manual
                  </button>
                  {showHistory == true && (
                    <>
                      <ModalKosonganSmall
                        isOpen={showHistory}
                        onClose={() => closeModalHistory()}
                        judul={'Add Manual Attendance'}
                      >
                        <>
                          <div className="flex flex-col gap-4 px-6 py-4">
                            <div className="flex flex-col gap-2">
                              <label className="text-sm font-semibold text-slate-700">
                                Employee <span className="text-red-500">*</span>
                              </label>
                              <Select
                                placeholder="Search and select employee..."
                                options={options}
                                onChange={(selectedId: any) => {
                                  handleChangePointDepatment(selectedId);
                                }}
                                className="react-select-container"
                                classNamePrefix="react-select"
                              />
                            </div>

                            <div className="flex flex-col gap-2">
                              <label className="text-sm font-semibold text-slate-700">
                                Date <span className="text-red-500">*</span>
                              </label>
                              <input
                                type="date"
                                className="px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                onChange={(e) => settglNew(e.target.value)}
                              />
                            </div>

                            <div className="flex flex-col gap-2">
                              <label className="text-sm font-semibold text-slate-700">
                                Time <span className="text-red-500">*</span>
                              </label>
                              <input
                                type="time"
                                className="px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                onChange={(e) => setHoursNew(e.target.value)}
                              />
                            </div>

                            <div className="flex flex-col gap-2">
                              <label className="text-sm font-semibold text-slate-700">
                                Check Type{' '}
                                <span className="text-red-500">*</span>
                              </label>
                              <div className="flex gap-4">
                                <label className="flex items-center gap-2 cursor-pointer">
                                  <input
                                    type="radio"
                                    className="w-4 h-4 text-blue-600 focus:ring-2 focus:ring-blue-500"
                                    value={0}
                                    name="tipecheck-add"
                                    checked={typeCheck === '0'}
                                    onChange={(e) =>
                                      setTypeCheck(e.target.value)
                                    }
                                  />
                                  <span className="text-sm font-medium text-slate-700">
                                    Check In
                                  </span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                  <input
                                    type="radio"
                                    className="w-4 h-4 text-blue-600 focus:ring-2 focus:ring-blue-500"
                                    value={1}
                                    name="tipecheck-add"
                                    checked={typeCheck === '1'}
                                    onChange={(e) =>
                                      setTypeCheck(e.target.value)
                                    }
                                  />
                                  <span className="text-sm font-medium text-slate-700">
                                    Check Out
                                  </span>
                                </label>
                              </div>
                            </div>

                            <button
                              disabled={isLoading}
                              onClick={() => {
                                postAbsen();
                              }}
                              className="mt-4 w-full px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white font-semibold rounded-lg transition-colors shadow-sm"
                            >
                              {isLoading ? 'Saving...' : 'Save Attendance'}
                            </button>
                          </div>
                        </>
                      </ModalKosonganSmall>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
          {/* Data Table Card */}
          <div className="bg-white rounded-xl shadow-lg overflow-hidden border border-slate-200">
            {/* Table Header */}
            <div className="bg-gradient-to-r from-slate-700 to-slate-600 px-8 py-4">
              <div className="grid grid-cols-12 gap-4 text-white font-semibold text-sm">
                <div className="col-span-1">No.</div>
                <div className="col-span-3">Employee Name</div>
                <div className="col-span-3">Check Date & Time</div>
                <div className="col-span-2">Type</div>
                <div className="col-span-3 text-center">Actions</div>
              </div>
            </div>

            {/* Table Body */}
            <div className="divide-y divide-slate-200">
              {filteredAbsen && filteredAbsen.length > 0 ? (
                filteredAbsen
                  ?.slice()
                  .sort((a: any, b: any) => {
                    const [rawDateA, rawTimeA] = a.tglCheck.split(' ');
                    const [dayA, monthA, yearA] = rawDateA.split('-');
                    const timePartsA = rawTimeA
                      .split(':')
                      .map((part: any) => parseInt(part, 10));

                    const dateA = new Date(
                      parseInt(yearA, 10),
                      parseInt(monthA, 10) - 1,
                      parseInt(dayA, 10),
                      timePartsA[0] || 0,
                      timePartsA[1] || 0,
                      timePartsA[2] || 0,
                    );

                    const [rawDateB, rawTimeB] = b.tglCheck.split(' ');
                    const [dayB, monthB, yearB] = rawDateB.split('-');
                    const timePartsB = rawTimeB
                      .split(':')
                      .map((part: any) => parseInt(part, 10));

                    const dateB = new Date(
                      parseInt(yearB, 10),
                      parseInt(monthB, 10) - 1,
                      parseInt(dayB, 10),
                      timePartsB[0] || 0,
                      timePartsB[1] || 0,
                      timePartsB[2] || 0,
                    );

                    return dateB.getTime() - dateA.getTime();
                  })
                  .map((data: any, i: any) => {
                    const [rawDate, rawTime] = data.tglCheck.split(' ');
                    const [day2, month2, year2] = rawDate.split('-');
                    const formattedDate2 = `${year2}-${month2.padStart(
                      2,
                      '0',
                    )}-${day2.padStart(2, '0')}`;

                    const formattedTime = normalizeJam(rawTime);

                    const date = formattedDate2;
                    const time = formattedTime;

                    return (
                      <div
                        key={i}
                        className="grid grid-cols-12 gap-4 px-8 py-4 hover:bg-slate-50 transition-colors"
                      >
                        <div className="col-span-1 text-slate-600 font-medium">
                          {i + 1}
                        </div>
                        <div className="col-span-3 text-slate-800 font-semibold">
                          {data.nama}
                        </div>
                        <div className="col-span-3 text-slate-600">
                          {data.tglCheck}
                        </div>
                        <div className="col-span-2">
                          <span
                            className={`inline-flex px-3 py-1 rounded-full text-xs font-semibold ${
                              data.checkType === 'Masuk'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {data.checkType}
                          </span>
                        </div>
                        <div className="col-span-3 flex gap-2">
                          <button
                            onClick={() =>
                              openEdit(i, date, time, data.checkType)
                            }
                            className="flex-1 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => hapusAbsen(data)}
                            className="flex-1 px-3 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg transition-colors"
                          >
                            Delete
                          </button>
                          <button
                            onClick={() =>
                              setLogKaryawan({
                                id: data.userid,
                                nama: data.nama,
                              })
                            }
                            title="Riwayat perubahan absen karyawan ini"
                            className="flex-1 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg transition-colors"
                          >
                            Riwayat
                          </button>
                        </div>

                        {/* Edit Modal */}
                        {showEdit[i] == true && (
                          <ModalKosonganSmall
                            isOpen={showEdit[i]}
                            onClose={() => closeEdit(i)}
                            judul={'Edit Attendance Record'}
                          >
                            <>
                              <div className="flex flex-col gap-4 px-6 py-4">
                                <div className="flex flex-col gap-2">
                                  <label className="text-sm font-semibold text-slate-700">
                                    Employee Name
                                  </label>
                                  <input
                                    type="text"
                                    className="px-4 py-2 bg-slate-100 border border-slate-300 rounded-lg text-slate-600 cursor-not-allowed"
                                    value={data.nama}
                                    readOnly
                                  />
                                </div>

                                <div className="flex flex-col gap-2">
                                  <label className="text-sm font-semibold text-slate-700">
                                    Original Check Time
                                  </label>
                                  <input
                                    type="text"
                                    className="px-4 py-2 bg-slate-100 border border-slate-300 rounded-lg text-slate-600 cursor-not-allowed"
                                    value={`${formatCheckTimeUTC(
                                      data.checkTime,
                                    )} (${data.checkType})`}
                                    readOnly
                                  />
                                </div>

                                <div className="flex flex-col gap-2">
                                  <label className="text-sm font-semibold text-slate-700">
                                    New Date{' '}
                                    <span className="text-red-500">*</span>
                                  </label>
                                  <input
                                    type="date"
                                    className="px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                    defaultValue={tglNewEdit}
                                    onChange={(e) =>
                                      settglNewEdit(e.target.value)
                                    }
                                  />
                                </div>

                                <div className="flex flex-col gap-2">
                                  <label className="text-sm font-semibold text-slate-700">
                                    New Time{' '}
                                    <span className="text-red-500">*</span>
                                  </label>
                                  <input
                                    type="time"
                                    step={1}
                                    className="px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                    defaultValue={hoursNewEdit}
                                    onChange={(e) =>
                                      setHoursNewEdit(e.target.value)
                                    }
                                  />
                                </div>

                                <div className="flex flex-col gap-2">
                                  <label className="text-sm font-semibold text-slate-700">
                                    Check Type{' '}
                                    <span className="text-red-500">*</span>
                                  </label>
                                  <div className="flex gap-4">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                      <input
                                        type="radio"
                                        className="w-4 h-4 text-blue-600 focus:ring-2 focus:ring-blue-500"
                                        value={0}
                                        checked={typeCheckEdit === 0}
                                        name={`tipecheck-${i}`}
                                        onChange={(e) =>
                                          setTypeCheckEdit(
                                            parseInt(e.target.value),
                                          )
                                        }
                                      />
                                      <span className="text-sm font-medium text-slate-700">
                                        Check In
                                      </span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                      <input
                                        type="radio"
                                        className="w-4 h-4 text-blue-600 focus:ring-2 focus:ring-blue-500"
                                        value={1}
                                        checked={typeCheckEdit === 1}
                                        name={`tipecheck-${i}`}
                                        onChange={(e) =>
                                          setTypeCheckEdit(
                                            parseInt(e.target.value),
                                          )
                                        }
                                      />
                                      <span className="text-sm font-medium text-slate-700">
                                        Check Out
                                      </span>
                                    </label>
                                  </div>
                                </div>

                                <button
                                  disabled={isLoading}
                                  onClick={() => {
                                    putAbsen(data, i);
                                  }}
                                  className="mt-4 w-full px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white font-semibold rounded-lg transition-colors shadow-sm"
                                >
                                  {isLoading
                                    ? 'Updating...'
                                    : 'Update Attendance'}
                                </button>
                              </div>
                            </>
                          </ModalKosonganSmall>
                        )}
                      </div>
                    );
                  })
              ) : (
                <div className="px-8 py-12 text-center">
                  <div className="text-slate-400 text-lg font-medium">
                    No attendance records found
                  </div>
                  <p className="text-slate-500 text-sm mt-2">
                    Try adjusting your search or date range
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Modal catatan (tambah / ubah / hapus) */}
          {pending && (
            <NoteConfirmModal
              key={`${pending.action}-${JSON.stringify(pending.payload)}`}
              pending={pending}
              isLoading={isLoading}
              error={pendingError}
              onConfirm={confirmPending}
              onClose={() => {
                setPending(null);
                setPendingError('');
              }}
            />
          )}

          {/* Modal riwayat perubahan per karyawan */}
          {logKaryawan && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
              <div
                className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                onClick={() => setLogKaryawan(null)}
              />
              <div className="relative w-full max-w-6xl max-h-[90vh] overflow-y-auto bg-slate-50 rounded-xl shadow-2xl">
                <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-3 bg-white border-b border-slate-200">
                  <h3 className="font-bold text-slate-800">
                    Riwayat Perubahan Absen — {logKaryawan.nama}
                  </h3>
                  <button
                    onClick={() => setLogKaryawan(null)}
                    className="text-slate-400 hover:text-slate-700 text-2xl leading-none"
                  >
                    ×
                  </button>
                </div>
                <div className="p-4">
                  <LogAbsenInOut
                    idKaryawan={logKaryawan.id}
                    namaKaryawan={logKaryawan.nama}
                  />
                </div>
              </div>
            </div>
          )}
        </main>
      )}
    </>
  );
}

export default TableAbsenMentah;
