import React, { useEffect, useState } from 'react';
import axios from 'axios';
import convertDateTime from '../../../../../utils/converDateTime';
import formatInteger from '../../../../../utils/formaterInteger';

// Approval inspeksi final (lihat frontend-inspeksi-final-approval.md)

export const FINAL_URL = `${import.meta.env.VITE_API_LINK}/qc/cs/inspeksiFinal`;

/** Role yang boleh approve / reject inspeksi final dari halaman QC. */
export const APPROVER_ROLES = ['admin', 'super admin', 'section head'];

export function canApproveFinal(me: any): boolean {
  return APPROVER_ROLES.includes(String(me?.role ?? '').toLowerCase());
}

export function useMe() {
  const [me, setMe] = useState<any>(null);
  useEffect(() => {
    axios
      .get(`${import.meta.env.VITE_API_LINK}/me`, { withCredentials: true })
      .then((res) => setMe(res.data))
      .catch(() => setMe(null));
  }, []);
  return me;
}

/** Qty dengan titik ribuan; kosong kalau belum diisi. */
export function formatQty(val: any): string {
  if (val === null || val === undefined || val === '') return '';
  const n = Number(val);
  return isNaN(n) ? String(val) : formatInteger(n);
}

export const isRevisi = (data: any) =>
  data?.status_approval === 'rejected' ||
  data?.status_approval === 'rejected fg';

export function apiMsg(err: any, fallback: string) {
  return (
    err?.response?.data?.msg || err?.response?.data?.message || fallback
  );
}

// ─── Badge status_approval ───────────────────────────────────────────────────
export function ApprovalBadge({ data }: { data: any }) {
  const s = data?.status_approval ?? null;
  let label = '';
  let cls = '';
  if (s === null || s === undefined || s === '') {
    if (data?.bagian_tiket === 'history') return <span className="text-gray-400">-</span>;
    label = 'Baru';
    cls = 'bg-sky-100 text-sky-700 border-sky-200';
  } else if (s === 'waiting') {
    label = 'Menunggu Approval';
    cls = 'bg-amber-100 text-amber-700 border-amber-200';
  } else if (s === 'approved') {
    label = 'Disetujui';
    cls = 'bg-green-100 text-green-700 border-green-200';
  } else if (s === 'rejected') {
    label = 'Revisi: ditolak atasan';
    cls = 'bg-red-100 text-red-700 border-red-200';
  } else if (s === 'rejected fg') {
    label = 'Revisi: ditolak FG';
    cls = 'bg-rose-100 text-rose-700 border-rose-200';
  } else {
    label = s;
    cls = 'bg-gray-100 text-gray-600 border-gray-200';
  }
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap ${cls}`}
    >
      {label}
    </span>
  );
}

// ─── Histori ─────────────────────────────────────────────────────────────────
const AKSI_LABEL: Record<string, { label: string; dot: string }> = {
  submit: { label: 'Dikerjakan QC', dot: 'bg-blue-500' },
  approve: { label: 'Disetujui atasan', dot: 'bg-green-500' },
  reject: { label: 'Ditolak atasan', dot: 'bg-red-500' },
  'reject fg': { label: 'Ditolak FG', dot: 'bg-rose-500' },
};

/** Item history reject / reject fg terakhir (alasan revisi). */
export function lastReject(history: any[] | undefined) {
  const list = (history ?? []).filter(
    (h) => h.aksi === 'reject' || h.aksi === 'reject fg',
  );
  return list.length > 0 ? list[list.length - 1] : null;
}

export function RevisiReason({ data, compact }: { data: any; compact?: boolean }) {
  if (!isRevisi(data)) return null;
  const r = lastReject(data?.history);
  if (!r) return null;
  if (compact) {
    return (
      <div className="text-[11px] text-red-600 mt-1 line-clamp-2">
        Alasan: {r.note || '-'} — {r.user?.nama ?? '-'},{' '}
        {convertDateTime(r.createdAt)}
      </div>
    );
  }
  return (
    <div className="mx-4 my-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
      <div className="flex items-center gap-2 mb-1">
        <ApprovalBadge data={data} />
        <span className="text-sm font-bold text-red-700">
          Tiket revisi — perbaiki isi checksheet lalu submit ulang
        </span>
      </div>
      <div className="text-sm text-red-800">
        <span className="font-semibold">Alasan:</span> {r.note || '-'}
      </div>
      <div className="text-xs text-red-500 mt-1">
        {AKSI_LABEL[r.aksi]?.label ?? r.aksi} oleh {r.user?.nama ?? '-'} ·{' '}
        {convertDateTime(r.createdAt)}
      </div>
    </div>
  );
}

function parseSnapshot(raw: any) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function SnapshotModal({ snapshot, onClose }: { snapshot: any; onClose: () => void }) {
  const fields: [string, any][] = [
    ['No Pallet', snapshot.no_pallet],
    ['No Packing', snapshot.no_packing],
    ['Qty Packing', snapshot.qty_packing],
    ['Jumlah Packing', snapshot.jumlah_packing],
    ['No Barcode', snapshot.no_barcode],
    ['Qty Kirim FG', formatQty(snapshot.quantity_kirim_fg)],
    ['Status', snapshot.status],
    ['Catatan', snapshot.catatan],
  ];
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] overflow-y-auto">
        <div className="sticky top-0 bg-white flex items-center justify-between px-5 py-3 border-b">
          <h3 className="font-bold text-gray-800">Isi checksheet saat disubmit</h3>
          <button onClick={onClose} className="text-2xl leading-none text-gray-400 hover:text-gray-700">
            ×
          </button>
        </div>
        <div className="p-5 space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-x-6 gap-y-1">
            {fields.map(([l, v]) => (
              <div key={l} className="flex justify-between gap-3 border-b border-gray-100 py-1">
                <span className="text-gray-500">{l}</span>
                <span className="font-semibold text-gray-800 text-right">
                  {v === null || v === undefined || v === '' ? '-' : String(v)}
                </span>
              </div>
            ))}
          </div>
          {Array.isArray(snapshot.inspeksi_final_sub) &&
            snapshot.inspeksi_final_sub.length > 0 && (
              <table className="w-full border text-xs">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="p-2 text-left">Qty Pcs</th>
                    <th className="p-2">Jumlah Diperiksa</th>
                    <th className="p-2">Lulus</th>
                    <th className="p-2">Tolak</th>
                    <th className="p-2">Reject</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.inspeksi_final_sub.map((s: any, i: number) => (
                    <tr key={i} className="border-t">
                      <td className="p-2">
                        {s.quantity_awal} s/d {s.quantity_akhir}
                      </td>
                      <td className="p-2 text-center">{s.jumlah}</td>
                      <td className="p-2 text-center">{s.kualitas_lulus}</td>
                      <td className="p-2 text-center">{s.kualitas_tolak}</td>
                      <td className="p-2 text-center">{s.reject ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          {Array.isArray(snapshot.inspeksi_final_point) &&
            snapshot.inspeksi_final_point.length > 0 && (
              <table className="w-full border text-xs">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="p-2">No</th>
                    <th className="p-2 text-left">Point Check</th>
                    <th className="p-2 text-left">Standar</th>
                    <th className="p-2">Hasil</th>
                    <th className="p-2">Qty Reject</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.inspeksi_final_point.map((p: any, i: number) => (
                    <tr key={i} className="border-t">
                      <td className="p-2 text-center">{i + 1}</td>
                      <td className="p-2">{p.point}</td>
                      <td className="p-2">{p.standar}</td>
                      <td className="p-2 text-center">{p.hasil ?? '-'}</td>
                      <td className="p-2 text-center">{p.qty ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
        </div>
      </div>
    </div>
  );
}

export function HistoryTimeline({ history }: { history: any[] | undefined }) {
  const [snapshot, setSnapshot] = useState<any>(null);
  const list = history ?? [];
  if (list.length === 0) return null;
  return (
    <div className="bg-white mt-2 p-4">
      <p className="text-sm text-blue-700 font-semibold mb-3">Histori</p>
      <ol className="relative border-l-2 border-gray-200 ml-2 space-y-4">
        {list.map((h: any, i: number) => {
          const a = AKSI_LABEL[h.aksi] ?? { label: h.aksi, dot: 'bg-gray-400' };
          const snap = h.aksi === 'submit' ? parseSnapshot(h.data_snapshot) : null;
          return (
            <li key={h.id ?? i} className="ml-4">
              <span
                className={`absolute -left-[7px] mt-1.5 w-3 h-3 rounded-full ${a.dot}`}
              />
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-gray-800">{a.label}</span>
                <span className="text-xs text-gray-500">
                  {h.user?.nama ?? '-'} · {convertDateTime(h.createdAt)}
                </span>
                {h.status_inspeksi && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 border border-gray-200">
                    {h.status_inspeksi}
                  </span>
                )}
              </div>
              <div className="text-sm text-gray-700 mt-0.5 whitespace-pre-wrap">
                {h.note || <span className="text-gray-400">-</span>}
              </div>
              {snap && (
                <button
                  type="button"
                  onClick={() => setSnapshot(snap)}
                  className="mt-1 text-xs font-semibold text-blue-600 hover:underline"
                >
                  {i < list.length - 1
                    ? 'Lihat isi sebelum revisi'
                    : 'Lihat isi saat submit'}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {snapshot && (
        <SnapshotModal snapshot={snapshot} onClose={() => setSnapshot(null)} />
      )}
    </div>
  );
}

// ─── Approve / Reject atasan ─────────────────────────────────────────────────
function ApprovalModal({
  type,
  data,
  onClose,
  onDone,
}: {
  type: 'approve' | 'reject';
  data: any;
  onClose: () => void;
  onDone: () => void;
}) {
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const isApprove = type === 'approve';
  const valid = isApprove || note.trim().length > 0;

  async function submit() {
    setLoading(true);
    setError('');
    try {
      await axios.put(
        `${FINAL_URL}/${type}/${data.id}`,
        isApprove ? { note: note.trim() || undefined } : { note: note.trim() },
        { withCredentials: true },
      );
      onDone();
    } catch (err: any) {
      setError(apiMsg(err, isApprove ? 'Gagal approve' : 'Gagal reject'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={() => !loading && onClose()} />
      <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-md">
        <div
          className={`px-5 py-3 rounded-t-xl text-white font-bold ${
            isApprove ? 'bg-green-600' : 'bg-red-600'
          }`}
        >
          {isApprove ? 'Approve Inspeksi Final' : 'Reject Inspeksi Final'}
          <div className="text-xs font-normal opacity-90">
            {data.no_jo} — {data.nama_produk}
          </div>
        </div>
        <div className="p-5 space-y-3 text-sm">
          <div className="bg-gray-50 rounded-lg p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-gray-500">Hasil inspeksi</span>
              <span className="font-semibold">{data.status ?? '-'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Qty kirim FG</span>
              <span className="font-semibold">{formatQty(data.quantity_kirim_fg) || '-'}</span>
            </div>
          </div>
          {isApprove ? (
            <div className="text-xs rounded-lg border border-green-200 bg-green-50 text-green-700 p-3">
              {data.status === 'bisa kirim'
                ? 'Setelah approve, incoming barang jadi baru dibuat di Finish Good.'
                : 'Hasil "tidak bisa di kirim": setelah approve, JO dikembalikan ke produksi.'}
            </div>
          ) : (
            <div className="text-xs rounded-lg border border-red-200 bg-red-50 text-red-700 p-3">
              Tiket dikembalikan ke QC untuk direvisi. Alasan reject akan tampil
              di layar QC.
            </div>
          )}
          <div>
            <label className="text-xs font-semibold text-gray-600">
              {isApprove ? 'Catatan (opsional)' : 'Alasan reject *'}
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isApprove ? 'cth: Sudah dicek' : 'cth: No pallet salah, cek ulang qty reject'}
              className="w-full mt-1 border border-gray-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
        </div>
        <div className="px-5 pb-5 flex gap-2 justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-700 text-sm font-semibold"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!valid || loading}
            className={`px-4 py-2 rounded-lg text-white text-sm font-semibold disabled:bg-gray-400 ${
              isApprove ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {loading ? 'Memproses…' : isApprove ? 'Approve' : 'Reject'}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Tombol Approve + Reject untuk tiket bagian_tiket = approval. */
export function FinalApprovalActions({
  data,
  onDone,
  size = 'sm',
}: {
  data: any;
  onDone: (type: 'approve' | 'reject') => void;
  size?: 'sm' | 'md';
}) {
  const [modal, setModal] = useState<'approve' | 'reject' | null>(null);
  if (data?.bagian_tiket !== 'approval') return null;
  const pad = size === 'md' ? 'px-4 py-2 text-sm' : 'px-3 py-1.5 text-xs';
  return (
    <>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setModal('approve')}
          className={`${pad} rounded-md bg-green-600 hover:bg-green-700 text-white font-bold uppercase`}
        >
          Approve
        </button>
        <button
          type="button"
          onClick={() => setModal('reject')}
          className={`${pad} rounded-md bg-red-600 hover:bg-red-700 text-white font-bold uppercase`}
        >
          Reject
        </button>
      </div>
      {modal && (
        <ApprovalModal
          type={modal}
          data={data}
          onClose={() => setModal(null)}
          onDone={() => {
            const t = modal;
            setModal(null);
            alert(t === 'approve' ? 'Approve berhasil' : 'Reject berhasil, tiket dikembalikan ke QC');
            onDone(t);
          }}
        />
      )}
    </>
  );
}
