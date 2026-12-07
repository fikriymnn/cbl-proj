import React from 'react';
import { DataTable, EmptyState, TD, TD_NUM, fmtNum, sortDesc } from './ui';

// Tabel "Waste All" (waste → kendala) dan "Kendala All" (kendala → waste).

const KategoriChip = ({ value }: { value: any }) => (
  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-slate-600">
    {value || '-'}
  </span>
);

export function WasteAllTable({ data }: { data: any[] | undefined }) {
  const rows = sortDesc(data, 'total_defect');
  if (rows.length === 0) return <EmptyState title="Data tidak ditemukan" />;

  return (
    <DataTable
      headers={[
        'Kode Waste',
        'Total Defect',
        'Kategori Kendala',
        'Kode Kendala',
        'Deskripsi Kendala',
        'Defect by Kendala',
      ]}
      numericCols={[1, 5]}
    >
      {rows.map((d: any, i: number) => {
        const subs = sortDesc(d.kendala, 'calculated_defect');
        const rowSpan = Math.max(subs.length, 1);
        const keyCells = (
          <>
            <td rowSpan={rowSpan} className={TD}>
              <span className="font-semibold">{d.kode_waste}</span> -{' '}
              {d.waste_desc}
            </td>
            <td rowSpan={rowSpan} className={TD_NUM}>
              {fmtNum(d.total_defect)}
            </td>
          </>
        );
        if (subs.length === 0) {
          return (
            <tr key={i}>
              {keyCells}
              <td className={`${TD} text-slate-400`} colSpan={4}>
                -
              </td>
            </tr>
          );
        }
        return subs.map((k: any, ii: number) => (
          <tr key={`${i}-${ii}`}>
            {ii === 0 && keyCells}
            <td className={TD}>
              <KategoriChip value={k.kategori_kendala} />
            </td>
            <td className={TD}>{k.kode_kendala}</td>
            <td className={TD}>{k.kendala_desc}</td>
            <td className={TD_NUM}>{fmtNum(k.calculated_defect)}</td>
          </tr>
        ));
      })}
    </DataTable>
  );
}

export function KendalaAllTable({ data }: { data: any[] | undefined }) {
  const rows = sortDesc(data, 'total_defect');
  if (rows.length === 0) return <EmptyState title="Data tidak ditemukan" />;

  return (
    <DataTable
      headers={[
        'Kategori Kendala',
        'Kode Kendala',
        'Total Defect',
        'Kode Waste',
        'Deskripsi Waste',
        'Defect by Waste',
      ]}
      numericCols={[2, 5]}
    >
      {rows.map((d: any, i: number) => {
        const subs = sortDesc(d.kode_waste, 'total_defect');
        const rowSpan = Math.max(subs.length, 1);
        const keyCells = (
          <>
            <td rowSpan={rowSpan} className={TD}>
              <KategoriChip value={d.kategori_kendala} />
            </td>
            <td rowSpan={rowSpan} className={TD}>
              <span className="font-semibold">{d.kode_kendala}</span> -{' '}
              {d.kendala_desc}
            </td>
            <td rowSpan={rowSpan} className={TD_NUM}>
              {fmtNum(d.total_defect)}
            </td>
          </>
        );
        if (subs.length === 0) {
          return (
            <tr key={i}>
              {keyCells}
              <td className={`${TD} text-slate-400`} colSpan={3}>
                -
              </td>
            </tr>
          );
        }
        return subs.map((w: any, ii: number) => (
          <tr key={`${i}-${ii}`}>
            {ii === 0 && keyCells}
            <td className={TD}>{w.kode_waste}</td>
            <td className={TD}>{w.waste_desc}</td>
            <td className={TD_NUM}>{fmtNum(w.total_defect)}</td>
          </tr>
        ));
      })}
    </DataTable>
  );
}
