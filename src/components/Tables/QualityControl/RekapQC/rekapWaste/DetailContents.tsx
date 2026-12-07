import React from 'react';
import {
  cleanList,
  dash,
  formatTanggal,
  getUniqueVerifikator,
} from '../exportRekapWaste';
import {
  sumWastes,
  temuanSectionsOf,
} from '../../../../../utils/qc/wasteSources';
import {
  DataTable,
  EmptyState,
  TD,
  TD_NUM,
  TemuanBadge,
  fmtNum,
  sortDesc,
} from './ui';

export type Mode = 'waste' | 'kendala';

/* ───────────────────────── Detail per proses ───────────────────────── */

/** Isi modal POTONG / CETAK / ...: defect per sumber data & inspektor. */
export function ProsesDetailContent({
  jo,
  proses,
}: {
  jo: any;
  proses: string;
}) {
  const data = jo.defectsByKategori?.[proses]?.data;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {temuanSectionsOf(data).map((section) => {
        const entries: any[] = Array.isArray(data?.[section.key])
          ? data[section.key]
          : [];
        return (
          <div
            key={section.key}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: section.color }}
                />
                {section.label}
              </span>
              <span className="text-xs font-semibold tabular-nums text-slate-500">
                {fmtNum(sumWastes(entries))} defect
              </span>
            </div>

            {entries.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-slate-400">
                Tidak ada temuan.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {entries.map((item: any, i: number) => (
                  <div key={i} className="px-4 py-3">
                    <p className="mb-1.5 text-xs font-semibold text-slate-700">
                      Inspektor: {dash(item.inspektor)}
                    </p>
                    {(item.wastes || []).map((w: any, wi: number) => (
                      <div
                        key={wi}
                        className="flex justify-between gap-3 py-0.5 text-xs"
                      >
                        <span className="text-slate-600">
                          <span className="font-semibold">{w.kode_waste}</span>
                          {w.waste_desc ? ` - ${w.waste_desc}` : ''}
                        </span>
                        <span className="font-semibold tabular-nums text-slate-900">
                          {fmtNum(w.total_defect)}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ─────────────────────── Detail waste / kendala ─────────────────────── */

const VERIF_HEADERS = [
  'Kode MR',
  'Tanggal Tiket',
  'Teknisi MTC',
  'Verifikator QC',
  'Operator',
  'Kode',
  'Masalah',
];

function VerifikatorRows({
  rows,
  withOperator,
}: {
  rows: any[];
  withOperator: boolean;
}) {
  return (
    <>
      {rows.map((v: any, i: number) => (
        <tr key={i} className="hover:bg-slate-50">
          <td className={TD}>{dash(v.kode_mr)}</td>
          <td className={TD}>{formatTanggal(v.tanggal_tiket)}</td>
          <td className={TD}>{dash(v.inspektor_mtc)}</td>
          <td className={TD}>{dash(v.verifikator_qc)}</td>
          {withOperator && <td className={TD}>{dash(v.operator)}</td>}
          <td className={TD}>{dash(v.kode_lkh)}</td>
          <td className={TD}>{dash(v.nama_kendala)}</td>
        </tr>
      ))}
    </>
  );
}

function InfoItem({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </dt>
      <dd className="truncate text-sm font-semibold text-slate-800">{value}</dd>
    </div>
  );
}

/** Isi modal saat kode waste / kendala pada kartu JO diklik. */
export function DefectDetailContent({
  mode,
  defect,
}: {
  mode: Mode;
  defect: any;
}) {
  const isWaste = mode === 'waste';
  const verifikator = getUniqueVerifikator(defect.verifikator_inspektor);
  const operators = cleanList(defect.operator_inspektor);

  const codeKey = isWaste ? 'kode_lkh' : 'kode_waste';
  const problemKey = isWaste ? 'masalah_lkh' : 'masalah';
  const refName = isWaste ? defect.kode_waste : defect.kendala_desc;

  const headers = [
    'No',
    'Inspektor',
    'Operator',
    'Mesin',
    isWaste ? 'Kode LKH' : 'Kode Waste',
    isWaste ? 'Masalah LKH' : 'Masalah Waste',
    'Sumber Data',
    'Defect',
  ];

  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <InfoItem
          label={isWaste ? 'Kode Waste' : 'Kode Kendala'}
          value={dash(isWaste ? defect.kode_waste : defect.kode_kendala)}
        />
        <InfoItem
          label="Deskripsi"
          value={dash(isWaste ? defect.waste_desc : defect.kendala_desc)}
        />
        <InfoItem label="Total Defect" value={fmtNum(defect.total_defect)} />
      </dl>

      <div>
        <h3 className="mb-2 text-sm font-bold text-slate-800">
          Teknisi QC / Verifikator QC berdasarkan{' '}
          {isWaste ? 'Kode Waste' : 'Kendala'}
        </h3>
        {verifikator.length > 0 ? (
          <DataTable headers={VERIF_HEADERS}>
            <VerifikatorRows rows={verifikator} withOperator />
          </DataTable>
        ) : (
          <p className="rounded-lg border border-dashed border-slate-200 bg-white px-4 py-3 text-sm text-slate-500">
            Tidak ada data inspektor QC / teknisi QC yang memiliki{' '}
            {isWaste ? 'waste' : 'kendala'} {dash(refName)}.
          </p>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-bold text-slate-800">
          {isWaste ? 'Detail Kendala' : 'Detail Waste'}
        </h3>
        {operators.length > 0 ? (
          <DataTable headers={headers} numericCols={[7]}>
            {operators.map((op: any, index: number) => {
              const nested = cleanList(op.verifikator_inspektor);
              return (
                <React.Fragment key={index}>
                  <tr className="hover:bg-slate-50">
                    <td className={TD}>{index + 1}</td>
                    <td className={TD}>{dash(op.inspektor)}</td>
                    <td className={TD}>{dash(op.operator)}</td>
                    <td className={TD}>{dash(op.mesin)}</td>
                    <td className={TD}>{dash(op[codeKey])}</td>
                    <td className={TD}>{dash(op[problemKey])}</td>
                    <td className={TD}>
                      <TemuanBadge temuan={op.temuan} />
                    </td>
                    <td className={TD_NUM}>{fmtNum(op.calculated_defect)}</td>
                  </tr>
                  {(nested.length > 0 || isWaste) && (
                    <tr>
                      <td
                        colSpan={headers.length}
                        className="border-b border-slate-100 bg-slate-50 px-6 py-3"
                      >
                        {nested.length > 0 ? (
                          <DataTable
                            headers={VERIF_HEADERS.filter(
                              (h) => h !== 'Operator',
                            )}
                          >
                            <VerifikatorRows
                              rows={nested}
                              withOperator={false}
                            />
                          </DataTable>
                        ) : (
                          <p className="text-xs text-slate-500">
                            Tidak ada data inspektor QC / teknisi QC yang
                            memiliki kendala {dash(op.kode_lkh)} -{' '}
                            {dash(op.masalah_lkh)}
                          </p>
                        )}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </DataTable>
        ) : (
          <EmptyState title="Tidak ada data inspektor" />
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Detail mesin ─────────────────────────── */

/** Isi modal kategori kendala "Mesin": rekap per mesin & per JO. */
export function MesinDetailContent({
  kendala,
  dataKendalaMesin,
}: {
  kendala: any;
  dataKendalaMesin: any[];
}) {
  const mesinList = sortDesc(dataKendalaMesin, 'total_calculated_defect');
  const joList: any[] = Array.isArray(kendala?.jo) ? kendala.jo : [];

  return (
    <div className="space-y-5">
      <div>
        <h3 className="mb-2 text-sm font-bold text-slate-800">Rekap Mesin</h3>
        <DataTable headers={['Mesin', 'Total Defect']} numericCols={[1]}>
          {mesinList.length > 0 ? (
            mesinList.map((m: any, i: number) => (
              <tr key={i} className="hover:bg-slate-50">
                <td className={TD}>{dash(m.mesin)}</td>
                <td className={TD_NUM}>{fmtNum(m.total_calculated_defect)}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td className={`${TD} text-center text-slate-400`} colSpan={2}>
                Tidak ada data mesin
              </td>
            </tr>
          )}
        </DataTable>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-bold text-slate-800">
          Rekap Mesin per JO
        </h3>
        {joList.length === 0 ? (
          <EmptyState title="Tidak ada data JO" />
        ) : (
          <div className="space-y-4">
            {joList.map((jo: any, index: number) => (
              <div key={index}>
                <p className="mb-1.5 text-sm font-semibold text-slate-700">
                  {index + 1}. {jo.no_jo}
                </p>
                {Array.isArray(jo.mesin) && jo.mesin.length > 0 && (
                  <DataTable
                    headers={[
                      'Mesin',
                      'Defect',
                      'Inspektor',
                      'Operator',
                      'Sumber Data',
                    ]}
                    numericCols={[1]}
                  >
                    {sortDesc(jo.mesin, 'total_calculated_defect').map(
                      (mesin: any, mi: number) => {
                        const ops: any[] = mesin.operator_inspektor || [];
                        if (ops.length === 0) {
                          return (
                            <tr key={mi}>
                              <td className={TD}>{dash(mesin.mesin)}</td>
                              <td className={TD_NUM}>
                                {fmtNum(mesin.total_calculated_defect)}
                              </td>
                              <td
                                className={`${TD} text-slate-400`}
                                colSpan={3}
                              >
                                Tidak ada kendala
                              </td>
                            </tr>
                          );
                        }
                        return ops.map((op: any, oi: number) => (
                          <tr key={`${mi}-${oi}`}>
                            {oi === 0 && (
                              <>
                                <td rowSpan={ops.length} className={TD}>
                                  {dash(mesin.mesin)}
                                </td>
                                <td rowSpan={ops.length} className={TD_NUM}>
                                  {fmtNum(mesin.total_calculated_defect)}
                                </td>
                              </>
                            )}
                            <td className={TD}>{dash(op.inspektor)}</td>
                            <td className={TD}>{dash(op.operator)}</td>
                            <td className={TD}>
                              <TemuanBadge temuan={op.temuan} />
                            </td>
                          </tr>
                        ));
                      },
                    )}
                  </DataTable>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
