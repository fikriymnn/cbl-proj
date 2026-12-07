import axios from 'axios';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Loading from '../../../Loading';
import convertTimeStampToDate from '../../../../utils/convertDate';
import { sumDefectPerSumber } from '../../../../utils/qc/wasteSources';
import {
  exportKendalaAll,
  exportKendalaByJo,
  exportWasteAll,
  exportWasteByJo,
} from './exportRekapWaste';
import JoCard from './rekapWaste/JoCard';
import { KendalaAllTable, WasteAllTable } from './rekapWaste/AllTables';
import {
  DefectDetailContent,
  MesinDetailContent,
  Mode,
  ProsesDetailContent,
} from './rekapWaste/DetailContents';
import { KategoriSummary, SumberSummary } from './rekapWaste/Summary';
import {
  EmptyState,
  Modal,
  SectionCard,
  StatTile,
  fmtNum,
} from './rekapWaste/ui';

/**
 * Rekap Waste QC.
 * Sumber data (lihat utils/qc/wasteSources): Sortir RS, Sampling Rabut,
 * Ampar Lem, Inspeksi Lem (periode_lem, defect "not ok"), dan Temuan Helper.
 */

type TabKey = 'wasteByJo' | 'wasteAll' | 'kendalaByJo' | 'kendalaAll';

const TABS: {
  key: TabKey;
  group: 'Waste' | 'Kendala';
  label: string;
  title: string;
}[] = [
  {
    key: 'wasteByJo',
    group: 'Waste',
    label: 'Waste by JO',
    title: 'Waste ke Kendala by JO',
  },
  {
    key: 'wasteAll',
    group: 'Waste',
    label: 'Waste All',
    title: 'Waste ke Kendala All',
  },
  {
    key: 'kendalaByJo',
    group: 'Kendala',
    label: 'Kendala by JO',
    title: 'Kendala ke Waste by JO',
  },
  {
    key: 'kendalaAll',
    group: 'Kendala',
    label: 'Kendala All',
    title: 'Kendala ke Waste All',
  },
];

type DetailState = { mode: Mode; jo: any; defect: any } | null;
type ProsesState = { jo: any; proses: string } | null;

const API = import.meta.env.VITE_API_LINK;

const lower = (v: any) => (v ? v.toString().toLowerCase() : '');

const filterJo = (list: any[] | undefined, query: string) => {
  if (!list) return [];
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter(
    (d: any) =>
      !d ||
      lower(d.no_jo).includes(q) ||
      lower(d.nama_produk).includes(q) ||
      lower(d.no_io).includes(q) ||
      lower(d.customer).includes(q),
  );
};

const inputCls =
  'rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-400';

function RekapWasteQC() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [waste, setWaste] = useState<any>();
  const [wasteMaster, setWasteMaster] = useState<any>();
  const [dateFrom, setDateFrom] = useState<string | null>(null);
  const [dateTo, setDateTo] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabKey>('wasteByJo');
  const [search, setSearch] = useState<Record<'waste' | 'kendala', string>>({
    waste: '',
    kendala: '',
  });

  const [prosesModal, setProsesModal] = useState<ProsesState>(null);
  const [detailModal, setDetailModal] = useState<DetailState>(null);
  const [mesinKendala, setMesinKendala] = useState<any>(null);

  useEffect(() => {
    getWasteMaster();
  }, []);

  async function getWasteMaster() {
    try {
      setIsLoading(true);
      const res = await axios.get(
        `${API}/master/produksi/wasteKendalaFormating`,
      );
      setWasteMaster(res.data.waste);
    } catch (err) {
      console.log('error get master waste', err);
    } finally {
      setIsLoading(false);
    }
  }

  async function getWaste(from: string | null, to: string | null) {
    try {
      setIsLoading(true);
      setError('');
      const resP1 = await axios.get(
        `${import.meta.env.VITE_API_LINK_P1}/api/waste-lkh`,
        { params: { first_date: from, last_date: to } },
      );
      const res = await axios.post(
        `${API}/reportWaste`,
        {
          data_waste_master: wasteMaster,
          data_waste_p1: resP1.data,
          start_date: from,
          end_date: to,
        },
        { withCredentials: true },
      );
      setWaste(res.data);
    } catch (err) {
      console.log('error get waste', err);
      setError('Gagal memuat data waste. Silakan coba lagi.');
    } finally {
      setIsLoading(false);
    }
  }

  const handleReset = () => {
    setDateFrom(null);
    setDateTo(null);
    getWaste(null, null);
  };

  // ── Data turunan ───────────────────────────────────────────────────────────
  const joWaste = useMemo(
    () => filterJo(waste?.dataWasteByJo, search.waste),
    [waste, search.waste],
  );
  const joKendala = useMemo(
    () => filterJo(waste?.dataWasteByJoReplace, search.kendala),
    [waste, search.kendala],
  );
  const kendalaList: any[] = waste?.dataByKategori?.dataKendala || [];
  const totalDefect = kendalaList.reduce(
    (s, k) => s + (Number(k.total_calculated_defect) || 0),
    0,
  );
  const sumber = useMemo(
    () => sumDefectPerSumber(waste?.dataWasteByJo),
    [waste],
  );

  const tab = TABS.find((t) => t.key === activeTab)!;
  const tabCount: Record<TabKey, number> = {
    wasteByJo: joWaste.length,
    wasteAll: waste?.dataWasteAll?.length || 0,
    kendalaByJo: joKendala.length,
    kendalaAll: waste?.dataWasteAllReplace?.length || 0,
  };

  const handleExport = () => {
    switch (activeTab) {
      case 'wasteByJo':
        return exportWasteByJo(joWaste, dateFrom, dateTo);
      case 'wasteAll':
        return exportWasteAll(waste?.dataWasteAll, dateFrom, dateTo);
      case 'kendalaByJo':
        return exportKendalaByJo(joKendala, dateFrom, dateTo);
      case 'kendalaAll':
        return exportKendalaAll(waste?.dataWasteAllReplace, dateFrom, dateTo);
    }
  };

  const openProses = useCallback(
    (jo: any, proses: string) => setProsesModal({ jo, proses }),
    [],
  );
  const openWasteDetail = useCallback(
    (jo: any, defect: any) => setDetailModal({ mode: 'waste', jo, defect }),
    [],
  );
  const openKendalaDetail = useCallback(
    (jo: any, defect: any) => setDetailModal({ mode: 'kendala', jo, defect }),
    [],
  );

  const periodeText =
    dateFrom || dateTo
      ? `${dateFrom ? convertTimeStampToDate(dateFrom) : '…'} – ${
          dateTo ? convertTimeStampToDate(dateTo) : '…'
        }`
      : 'Semua tanggal';

  // ── Render ─────────────────────────────────────────────────────────────────
  const renderJoList = (mode: Mode, list: any[]) => {
    const key = mode;
    return (
      <div className="space-y-4">
        <div className="relative max-w-md">
          <input
            type="text"
            value={search[key]}
            onChange={(e) =>
              setSearch((s) => ({ ...s, [key]: e.target.value }))
            }
            className={`${inputCls} w-full pl-9`}
            placeholder="Cari JO, IO, customer, produk..."
          />
          <svg
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <circle cx="11" cy="11" r="7" strokeWidth={2} />
            <path d="M20 20l-3.5-3.5" strokeWidth={2} strokeLinecap="round" />
          </svg>
        </div>
        {list.length === 0 ? (
          <EmptyState
            title="Data tidak ditemukan"
            hint={search[key] ? 'Coba kata kunci lain.' : undefined}
          />
        ) : (
          list.map((data: any, i: number) => (
            <JoCard
              key={`${data.no_jo}-${i}`}
              data={data}
              index={i}
              mode={mode}
              onOpenProses={openProses}
              onOpenDetail={
                mode === 'waste' ? openWasteDetail : openKendalaDetail
              }
            />
          ))
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {isLoading && <Loading />}

      {/* Header & filter */}
      <section className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-800">Rekap Waste QC</h2>
            <p className="text-xs text-slate-500">
              Sumber: Sortir RS, Sampling Rabut, Ampar Lem, Inspeksi Lem (defect
              not ok), dan Temuan Helper LKH
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              Dari
              <input
                type="date"
                className={inputCls}
                value={dateFrom ?? ''}
                onChange={(e) => setDateFrom(e.target.value || null)}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              Sampai
              <input
                type="date"
                className={inputCls}
                value={dateTo ?? ''}
                onChange={(e) => setDateTo(e.target.value || null)}
              />
            </label>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => getWaste(dateFrom, dateTo)}
              className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              Tampilkan
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={handleReset}
              className="rounded-lg border border-slate-200 px-5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
            >
              Reset
            </button>
          </div>
        </div>
        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </p>
        )}
      </section>

      {!waste ? (
        <EmptyState
          title="Belum ada data"
          hint='Pilih rentang tanggal lalu klik "Tampilkan" (kosongkan tanggal untuk semua data).'
        />
      ) : (
        <>
          {/* Ringkasan */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label="Periode"
              value={<span className="text-base">{periodeText}</span>}
            />
            <StatTile
              label="Total Defect"
              value={fmtNum(Math.round(totalDefect))}
              hint="Akumulasi semua kategori kendala"
            />
            <StatTile
              label="Total JO Waste"
              value={fmtNum(waste?.dataWasteByJo?.length ?? 0)}
            />
            <StatTile
              label="Total JO Kendala"
              value={fmtNum(waste?.dataWasteByJoReplace?.length ?? 0)}
            />
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <SectionCard
                title="Detail by Kategori Kendala"
                subtitle="Klik kategori Mesin untuk melihat rekap per mesin"
              >
                <KategoriSummary
                  kendalaList={kendalaList}
                  onOpenMesin={setMesinKendala}
                />
              </SectionCard>
            </div>
            <SectionCard
              title="Defect per Sumber Data"
              subtitle="Dari data Waste by JO"
            >
              <SumberSummary sumber={sumber} />
            </SectionCard>
          </div>

          {/* Tab */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 pt-4">
              <nav className="flex flex-wrap gap-6" aria-label="Jenis rekap">
                {(['Waste', 'Kendala'] as const).map((group) => (
                  <div key={group} className="flex items-end gap-1">
                    <span className="mb-2.5 mr-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      {group}
                    </span>
                    {TABS.filter((t) => t.group === group).map((t) => {
                      const active = t.key === activeTab;
                      return (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => setActiveTab(t.key)}
                          className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-sm font-semibold transition-colors ${
                            active
                              ? 'border-blue-600 text-blue-600'
                              : 'border-transparent text-slate-500 hover:text-slate-700'
                          }`}
                        >
                          {t.label}
                          <span
                            className={`rounded-full px-1.5 text-[10px] ${
                              active
                                ? 'bg-blue-100 text-blue-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {tabCount[t.key]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </nav>
              <button
                type="button"
                onClick={handleExport}
                disabled={tabCount[activeTab] === 0}
                className="mb-3 flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <svg
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 4v12m0 0l-4-4m4 4l4-4M4 20h16"
                  />
                </svg>
                Export Excel
              </button>
            </div>

            <div className="p-5">
              <div className="mb-4">
                <h3 className="text-base font-bold text-slate-800">
                  {tab.title}
                </h3>
                <p className="text-xs text-slate-500">{periodeText}</p>
              </div>
              {activeTab === 'wasteByJo' && renderJoList('waste', joWaste)}
              {activeTab === 'wasteAll' && (
                <WasteAllTable data={waste?.dataWasteAll} />
              )}
              {activeTab === 'kendalaByJo' &&
                renderJoList('kendala', joKendala)}
              {activeTab === 'kendalaAll' && (
                <KendalaAllTable data={waste?.dataWasteAllReplace} />
              )}
            </div>
          </section>
        </>
      )}

      {/* Modal detail proses (POTONG, CETAK, dst) */}
      {prosesModal && (
        <Modal
          title={`Detail ${prosesModal.proses}`}
          subtitle={`JO ${prosesModal.jo.no_jo}`}
          headerRight={
            <div className="text-right">
              <p className="text-[11px] text-slate-500">Total defect</p>
              <p className="text-lg font-bold tabular-nums text-blue-600">
                {fmtNum(
                  prosesModal.jo.defectsByKategori?.[prosesModal.proses]
                    ?.total_defect ?? 0,
                )}
              </p>
            </div>
          }
          onClose={() => setProsesModal(null)}
        >
          <ProsesDetailContent
            jo={prosesModal.jo}
            proses={prosesModal.proses}
          />
        </Modal>
      )}

      {/* Modal detail waste / kendala */}
      {detailModal && (
        <Modal
          title={
            detailModal.mode === 'waste'
              ? `${detailModal.defect.kode_waste} - ${detailModal.defect.waste_desc}`
              : `${detailModal.defect.kode_kendala ?? '-'} - ${
                  detailModal.defect.kendala_desc ?? '-'
                }`
          }
          subtitle={`Detail ${
            detailModal.mode === 'waste' ? 'waste' : 'kendala'
          } · JO ${detailModal.jo.no_jo}`}
          onClose={() => setDetailModal(null)}
        >
          <DefectDetailContent
            mode={detailModal.mode}
            defect={detailModal.defect}
          />
        </Modal>
      )}

      {/* Modal detail kategori Mesin */}
      {mesinKendala && (
        <Modal
          title="Detail Kategori Mesin"
          subtitle={periodeText}
          onClose={() => setMesinKendala(null)}
        >
          <MesinDetailContent
            kendala={mesinKendala}
            dataKendalaMesin={waste?.dataByKategori?.dataKendalaMesin}
          />
        </Modal>
      )}
    </div>
  );
}

export default RekapWasteQC;
