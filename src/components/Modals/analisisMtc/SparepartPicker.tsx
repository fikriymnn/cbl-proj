import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  MesinMtc,
  SparepartStok,
  SparepartTerpasang,
  norm,
} from './sparepartTypes';
import { GradeBadge, SisaUmurBadge } from './SparepartBadges';

const API = import.meta.env.VITE_API_LINK;

type PickerMode = 'terpasang' | 'stok';

interface Props<T> {
  mode: PickerMode;
  mesinList: MesinMtc[];
  initialIdMesin: number | null;
  /** id yang sudah dipakai baris lain (tidak bisa dipilih lagi) */
  disabledIds?: Set<number>;
  /** jumlah pemakaian stok oleh baris lain, untuk hitung sisa stok */
  stokTerpakai?: Map<number, number>;
  onSelect: (item: T, idMesin: number) => void;
  onClose: () => void;
}

const TITLE: Record<PickerMode, string> = {
  terpasang: 'Pilih Sparepart Terpasang',
  stok: 'Pilih Sparepart Pengganti dari Stok',
};

const SUBTITLE: Record<PickerMode, string> = {
  terpasang: 'Sparepart di mesin yang diganti / di-service',
  stok: 'Sparepart baru yang dipasang (stok berkurang 1 setelah verifikasi QC)',
};

function SparepartPicker<T extends SparepartTerpasang | SparepartStok>({
  mode,
  mesinList,
  initialIdMesin,
  disabledIds,
  stokTerpakai,
  onSelect,
  onClose,
}: Props<T>) {
  const [idMesin, setIdMesin] = useState<number | null>(initialIdMesin);
  const [items, setItems] = useState<T[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!idMesin) {
      setItems([]);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setError('');
    const url =
      mode === 'terpasang' ? `${API}/master/sparepart` : `${API}/stokSparepart`;
    axios
      .get(url, { params: { id_mesin: idMesin }, withCredentials: true })
      .then((res) => {
        if (cancelled) return;
        setItems(Array.isArray(res.data) ? res.data : res.data?.data ?? []);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setError('Gagal memuat sparepart.');
      })
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [idMesin, mode]);

  // Esc untuk menutup
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const filtered = useMemo(() => {
    const q = norm(search);
    if (!q) return items;
    return items.filter((it: any) =>
      [it.kode, it.nama_sparepart, it.posisi_part, it.lokasi, it.part_number]
        .map(norm)
        .some((v) => v.includes(q)),
    );
  }, [items, search]);

  const sisaStok = (it: SparepartStok) =>
    it.stok - (stokTerpakai?.get(it.id) ?? 0);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-sm font-bold text-slate-800">{TITLE[mode]}</h3>
            <p className="mt-0.5 text-xs text-slate-500">{SUBTITLE[mode]}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Tutup"
          >
            ✕
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 border-b border-slate-100 px-5 py-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Mesin
            </label>
            <select
              value={idMesin ?? ''}
              onChange={(e) =>
                setIdMesin(e.target.value ? Number(e.target.value) : null)
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              <option value="">Pilih mesin...</option>
              {mesinList.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nama_mesin}
                  {m.id === initialIdMesin ? ' (mesin tiket)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Cari
            </label>
            <input
              type="text"
              value={search}
              autoFocus
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                mode === 'terpasang'
                  ? 'Kode, nama, atau posisi part...'
                  : 'Kode, nama, atau lokasi...'
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
          </div>
        </div>

        <div className="flex-1 overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Kode</th>
                <th className="px-4 py-2.5 font-semibold">Sparepart</th>
                {mode === 'terpasang' ? (
                  <>
                    <th className="px-4 py-2.5 font-semibold">Posisi</th>
                    <th className="px-4 py-2.5 text-center font-semibold">
                      Grade
                    </th>
                    <th className="px-4 py-2.5 text-right font-semibold">
                      Sisa Umur
                    </th>
                  </>
                ) : (
                  <>
                    <th className="px-4 py-2.5 font-semibold">Lokasi</th>
                    <th className="px-4 py-2.5 text-center font-semibold">
                      Grade
                    </th>
                    <th className="px-4 py-2.5 text-right font-semibold">
                      Umur
                    </th>
                    <th className="px-4 py-2.5 text-right font-semibold">
                      Stok
                    </th>
                  </>
                )}
                <th className="w-24 px-4 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((raw) => {
                const isTerpasang = mode === 'terpasang';
                const it = raw as any;
                const stok = isTerpasang ? 0 : sisaStok(it as SparepartStok);
                const used = disabledIds?.has(it.id);
                const habis = !isTerpasang && stok <= 0;
                const blocked = used || habis;
                return (
                  <tr
                    key={it.id}
                    className={
                      blocked
                        ? 'bg-slate-50 text-slate-400'
                        : 'hover:bg-blue-50'
                    }
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 font-semibold">
                      {it.kode || '-'}
                    </td>
                    <td className="px-4 py-2.5">{it.nama_sparepart}</td>
                    {isTerpasang ? (
                      <>
                        <td className="px-4 py-2.5">{it.posisi_part || '-'}</td>
                        <td className="px-4 py-2.5 text-center">
                          <GradeBadge grade={it.grade_2} />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <SisaUmurBadge
                            sisa={it.sisa_umur}
                            actual={it.actual_umur}
                            jenis={it.jenis_part}
                          />
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-2.5">{it.lokasi || '-'}</td>
                        <td className="px-4 py-2.5 text-center">
                          <GradeBadge grade={it.grade} />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {it.umur_sparepart != null
                            ? Number(it.umur_sparepart).toLocaleString('id-ID')
                            : '-'}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-semibold ${
                            habis ? 'text-red-500' : 'text-slate-800'
                          }`}
                        >
                          {stok}
                        </td>
                      </>
                    )}
                    <td className="px-4 py-2.5 text-right">
                      {blocked ? (
                        <span className="text-[11px] italic">
                          {used ? 'Sudah dipilih' : 'Stok habis'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelect(raw, idMesin!)}
                          className="w-full rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          Pilih
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {(isLoading || error || filtered.length === 0) && (
            <p
              className={`px-4 py-10 text-center text-xs ${
                error ? 'text-red-500' : 'text-slate-400'
              }`}
            >
              {isLoading
                ? 'Memuat sparepart...'
                : error
                ? error
                : !idMesin
                ? 'Pilih mesin terlebih dahulu.'
                : search
                ? `Tidak ada sparepart yang cocok dengan "${search}".`
                : 'Belum ada sparepart untuk mesin ini.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default SparepartPicker;
