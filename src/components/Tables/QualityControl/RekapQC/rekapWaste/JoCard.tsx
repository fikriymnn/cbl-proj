import React from 'react';
import { PROSES_LIST } from '../../../../../utils/qc/wasteSources';
import { Mode } from './DetailContents';
import { DataTable, TD, TD_NUM, fmtNum, sortDesc } from './ui';

interface Props {
  data: any;
  index: number;
  mode: Mode;
  onOpenProses: (jo: any, proses: string) => void;
  onOpenDetail: (jo: any, defect: any) => void;
}

/** Kartu satu JO: info JO, defect per proses, dan tabel waste ↔ kendala. */
function JoCard({ data, index, mode, onOpenProses, onOpenDetail }: Props) {
  const isWaste = mode === 'waste';

  const defects = sortDesc(
    (data.defects || []).filter((d: any) => isWaste || !!d.kode_kendala),
    'total_defect',
  );

  const headers = isWaste
    ? ['Kode Waste', 'Total Defect', 'Kendala', 'Defect by Kendala']
    : ['Kode Kendala', 'Total Defect', 'Waste', 'Defect by Waste'];

  const keyLabel = (d: any) =>
    isWaste ? (
      <>
        <span className="font-semibold">{d.kode_waste}</span> - {d.waste_desc}
      </>
    ) : (
      <>
        <span className="mr-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-slate-600">
          {d.kategori_kendala || '-'}
        </span>
        <span className="font-semibold">{d.kode_kendala || 'No Kode'}</span> -{' '}
        {d.kendala_desc || 'No Description'}
      </>
    );

  const subLabel = (k: any) =>
    isWaste ? (
      <>
        <span className="mr-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-slate-600">
          {k.kategori_kendala || '-'}
        </span>
        {k.kode_kendala} - {k.kendala_desc}
      </>
    ) : (
      <>
        <span className="font-semibold">{k.kode_waste}</span> - {k.waste_desc}
      </>
    );

  return (
    <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-6 min-w-[24px] items-center justify-center rounded-full bg-blue-50 px-1.5 text-[11px] font-bold text-blue-700">
              {index + 1}
            </span>
            <h4 className="text-base font-bold text-slate-800">{data.no_jo}</h4>
            {data.no_io && (
              <span className="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                IO {data.no_io}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            <span className="font-medium text-slate-700">
              {data.customer || '-'}
            </span>
            <span className="mx-1.5 text-slate-300">•</span>
            {data.nama_produk || '-'}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Total Defect
          </p>
          <p className="text-2xl font-bold tabular-nums text-slate-900">
            {fmtNum(data.total_defect)}
          </p>
        </div>
      </header>

      {/* Defect per proses: klik untuk detail per sumber data */}
      <div className="grid grid-cols-3 gap-2 border-b border-slate-100 bg-slate-50/60 px-5 py-3 sm:grid-cols-6">
        {PROSES_LIST.map((proses) => {
          const total =
            Number(data.defectsByKategori?.[proses]?.total_defect) || 0;
          return (
            <button
              key={proses}
              type="button"
              onClick={() => onOpenProses(data, proses)}
              title={`Lihat detail ${proses}`}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-left transition hover:border-blue-300 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                {proses}
              </p>
              <p
                className={`text-sm font-bold tabular-nums ${
                  total > 0 ? 'text-blue-600' : 'text-slate-300'
                }`}
              >
                {fmtNum(total)}
              </p>
            </button>
          );
        })}
      </div>

      <div className="p-4">
        {defects.length === 0 ? (
          <p className="py-4 text-center text-sm text-slate-400">
            Tidak ada data {isWaste ? 'waste' : 'kendala'}.
          </p>
        ) : (
          <DataTable headers={headers} numericCols={[1, 3]}>
            {defects.map((d: any, ii: number) => {
              const subs = sortDesc(d.kendala, 'calculated_defect');
              const rowSpan = Math.max(subs.length, 1);
              const keyCells = (
                <>
                  <td rowSpan={rowSpan} className={TD}>
                    <button
                      type="button"
                      onClick={() => onOpenDetail(data, d)}
                      className="text-left text-blue-600 hover:underline"
                      title="Lihat detail"
                    >
                      {keyLabel(d)}
                    </button>
                  </td>
                  <td rowSpan={rowSpan} className={TD_NUM}>
                    {fmtNum(d.total_defect ?? 0)}
                  </td>
                </>
              );

              if (subs.length === 0) {
                return (
                  <tr key={ii}>
                    {keyCells}
                    <td className={`${TD} text-slate-400`} colSpan={2}>
                      {isWaste
                        ? 'Tidak ada data kendala'
                        : 'Tidak ada data waste'}
                    </td>
                  </tr>
                );
              }

              return subs.map((k: any, iii: number) => (
                <tr key={`${ii}-${iii}`}>
                  {iii === 0 && keyCells}
                  <td className={TD}>{subLabel(k)}</td>
                  <td className={TD_NUM}>{fmtNum(k.calculated_defect)}</td>
                </tr>
              ));
            })}
          </DataTable>
        )}
      </div>
    </article>
  );
}

export default React.memo(JoCard);
