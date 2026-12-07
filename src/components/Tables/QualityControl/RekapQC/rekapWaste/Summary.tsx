import React from 'react';
import { DataTable, TD, TD_NUM, fmtNum } from './ui';

const pct = (part: number, total: number) =>
  total > 0 ? (part / total) * 100 : 0;

function PctBar({
  value,
  color = '#257de0',
}: {
  value: number;
  color?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full"
          style={{ width: `${Math.min(100, value)}%`, backgroundColor: color }}
        />
      </div>
      <span className="w-14 text-right text-xs font-semibold tabular-nums text-slate-700">
        {value.toFixed(2)}%
      </span>
    </div>
  );
}

/** Rekap per kategori kendala; baris "Mesin" bisa diklik untuk detail mesin. */
export function KategoriSummary({
  kendalaList,
  onOpenMesin,
}: {
  kendalaList: any[];
  onOpenMesin: (kendala: any) => void;
}) {
  const totalQty = kendalaList.reduce(
    (s, k) => s + (Number(k.total_calculated_defect) || 0),
    0,
  );
  const totalFrek = kendalaList.reduce((s, k) => s + (k.jo?.length || 0), 0);

  if (kendalaList.length === 0)
    return <p className="text-sm text-slate-400">Tidak ada data kategori.</p>;

  return (
    <DataTable
      headers={['Kategori', 'Qty', '% Qty', 'Frekuensi (JO)', '% Frekuensi']}
      numericCols={[1, 3]}
    >
      {kendalaList.map((k: any, i: number) => {
        const qty = Number(k.total_calculated_defect) || 0;
        const frek = k.jo?.length || 0;
        const isMesin = k.kategori_kendala == 'Mesin';
        const label =
          k.kategori_kendala == 0 || k.kategori_kendala == null
            ? '0'
            : k.kategori_kendala;
        return (
          <tr key={i} className="hover:bg-slate-50">
            <td className={TD}>
              {isMesin ? (
                <button
                  type="button"
                  onClick={() => onOpenMesin(k)}
                  className="font-semibold text-blue-600 hover:underline"
                  title="Lihat detail per mesin"
                >
                  {label} ↗
                </button>
              ) : (
                <span className="font-medium">{label}</span>
              )}
            </td>
            <td className={TD_NUM}>{fmtNum(Math.round(qty))}</td>
            <td className={TD}>
              <PctBar value={pct(qty, totalQty)} />
            </td>
            <td className={TD_NUM}>{fmtNum(frek)}</td>
            <td className={TD}>
              <PctBar value={pct(frek, totalFrek)} />
            </td>
          </tr>
        );
      })}
    </DataTable>
  );
}

/** Total defect per sumber data (Sortir RS, Sampling Rabut, ..., Inspeksi Lem). */
export function SumberSummary({
  sumber,
}: {
  sumber: { key: string; label: string; color: string; total: number }[];
}) {
  const total = sumber.reduce((s, x) => s + x.total, 0);
  return (
    <ul className="space-y-3">
      {sumber.map((s) => (
        <li key={s.key}>
          <div className="mb-1 flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 font-medium text-slate-700">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              {s.label}
            </span>
            <span className="tabular-nums text-slate-900">
              <span className="font-semibold">{fmtNum(s.total)}</span>
              <span className="ml-1.5 text-xs text-slate-400">
                {pct(s.total, total).toFixed(1)}%
              </span>
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full"
              style={{
                width: `${pct(s.total, total)}%`,
                backgroundColor: s.color,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
