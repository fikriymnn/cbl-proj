import { useEffect, useState } from 'react';
import axios from 'axios';
import Loading from '../../Loading';

// Bagian form yang dipakai bersama modal analisis OS2 & OS3.

export const API = import.meta.env.VITE_API_LINK;

export const inputCls =
  'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-400';

export const PENDING = 'pending';
export const ALASAN_PENDING = ['man', 'sparepart', 'time'];

// ─── Helpers ──────────────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');

export function fmtTanggal(v: string | null | undefined) {
  if (!v) return '-';
  const d = new Date(v);
  if (isNaN(d.getTime())) return '-';
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
}

export function fmtJam(v: string | null | undefined) {
  if (!v) return '-';
  const d = new Date(v);
  if (isNaN(d.getTime())) return '-';
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function errorMessage(err: unknown) {
  const e = err as {
    response?: { data?: { msg?: string; message?: string } };
  };
  return (
    e?.response?.data?.msg ?? e?.response?.data?.message ?? 'Terjadi kesalahan.'
  );
}

export async function uploadFoto(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await axios.post<{
    fileName?: string;
    filename?: string;
    file?: string;
  }>(`${API}/images`, formData, {
    withCredentials: true,
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data.fileName ?? res.data.filename ?? res.data.file ?? '';
}

// ─── Master kode analisis & skor ──────────────────────────────────────────────

export interface KodeAnalisis {
  kode_analisis: string;
  nama_analisis: string;
  bagian_analisis: string;
}

export interface SkorPerbaikan {
  skor: number;
  nama_skor: string;
}

export function useMasterAnalisis() {
  const [kodeAnalisisList, setKodeAnalisisList] = useState<KodeAnalisis[]>([]);
  const [skorList, setSkorList] = useState<SkorPerbaikan[]>([]);

  useEffect(() => {
    const opts = { withCredentials: true };
    axios
      .get<KodeAnalisis[]>(`${API}/master/kodeAnalisis`, opts)
      .then((res) => setKodeAnalisisList(res.data))
      .catch(console.error);
    axios
      .get<SkorPerbaikan[]>(`${API}/master/skorMtc`, opts)
      .then((res) => setSkorList(res.data))
      .catch(console.error);
  }, []);

  return { kodeAnalisisList, skorList };
}

/** URL preview untuk file foto, dibersihkan otomatis. */
export function useFotoPreview(foto: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!foto) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(foto);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [foto]);
  return url;
}

// ─── UI ───────────────────────────────────────────────────────────────────────

export function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
    </div>
  );
}

export function TiketInfo({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-xl border border-slate-100 bg-slate-50 p-4 sm:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            {label}
          </dt>
          <dd className="truncate text-sm font-medium text-slate-800">
            {value || '-'}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function KodeAnalisisSelect({
  list,
  value,
  onChange,
}: {
  list: KodeAnalisis[];
  value: KodeAnalisis | null;
  onChange: (v: KodeAnalisis | null) => void;
}) {
  return (
    <select
      value={value?.kode_analisis ?? ''}
      onChange={(e) =>
        onChange(list.find((k) => k.kode_analisis === e.target.value) ?? null)
      }
      className={inputCls}
    >
      <option value="">Pilih kode penyebab...</option>
      {list.map((k) => (
        <option key={k.kode_analisis} value={k.kode_analisis}>
          {k.kode_analisis} — {k.nama_analisis}
        </option>
      ))}
    </select>
  );
}

/** Tipe maintenance: nama_skor dari master, atau 'pending'. */
export function TipeMaintenanceSelect({
  list,
  value,
  onChange,
  allowPending,
}: {
  list: SkorPerbaikan[];
  value: string;
  onChange: (v: string) => void;
  allowPending: boolean;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={inputCls}
    >
      <option value="">Pilih tipe...</option>
      {list.map((s) => (
        <option key={s.nama_skor} value={s.nama_skor}>
          {s.skor}% — {s.nama_skor}
        </option>
      ))}
      {allowPending && <option value={PENDING}>0% — Pending</option>}
    </select>
  );
}

export function AlasanPendingPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Field label="Alasan Pending" required>
      <div className="flex gap-2">
        {ALASAN_PENDING.map((val) => (
          <button
            key={val}
            type="button"
            onClick={() => onChange(val)}
            className={`rounded-lg border px-4 py-2 text-sm capitalize transition-colors ${
              value === val
                ? 'border-amber-500 bg-amber-500 font-semibold text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-amber-50'
            }`}
          >
            {val}
          </button>
        ))}
      </div>
    </Field>
  );
}

/** Kerangka modal: header, isi yang bisa di-scroll, footer berisi error + tombol. */
export function ModalShell({
  title,
  subtitle,
  subtitleTone = 'muted',
  isSubmitting,
  error,
  submitLabel,
  submitTone = 'blue',
  onClose,
  onSubmit,
  children,
  extra,
}: {
  title: string;
  subtitle: string;
  subtitleTone?: 'muted' | 'warning';
  isSubmitting: boolean;
  error: string;
  submitLabel: string;
  submitTone?: 'blue' | 'amber';
  onClose: () => void;
  onSubmit: () => void;
  children: React.ReactNode;
  extra?: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm">
      <div className="flex max-h-[95vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl">
        {isSubmitting && <Loading />}

        <header className="flex items-center gap-3 border-b border-slate-100 px-6 py-4">
          <div className="flex-1">
            <h2 className="text-base font-bold text-slate-800">{title}</h2>
            <p
              className={`text-xs ${
                subtitleTone === 'warning' ? 'text-amber-600' : 'text-slate-500'
              }`}
            >
              {subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Tutup"
          >
            ✕
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {children}
        </div>

        <footer className="space-y-2 border-t border-slate-100 px-6 py-4">
          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={onSubmit}
              disabled={isSubmitting}
              className={`rounded-xl px-6 py-2.5 text-sm font-bold text-white transition-colors disabled:opacity-60 ${
                submitTone === 'amber'
                  ? 'bg-amber-500 hover:bg-amber-600'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {isSubmitting ? 'Menyimpan...' : submitLabel}
            </button>
          </div>
        </footer>

        {extra}
      </div>
    </div>
  );
}
