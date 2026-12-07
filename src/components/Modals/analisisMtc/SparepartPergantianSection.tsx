import { useMemo, useState } from 'react';
import SparepartPicker from './SparepartPicker';
import { GradeBadge, SisaUmurBadge } from './SparepartBadges';
import {
  MesinMtc,
  PergantianItem,
  SparepartStok,
  SparepartTerpasang,
  TipePerbaikan,
  newPergantianItem,
} from './sparepartTypes';
import { SumberDefault } from './useMesinMtc';

interface Props {
  items: PergantianItem[];
  onChange: (items: PergantianItem[]) => void;
  mesinList: MesinMtc[];
  defaultIdMesin: number | null;
  sumberDefault: SumberDefault;
  namaMesinTiket: string;
  /** false = hanya ganti (OS3), pilihan Ganti/Service disembunyikan */
  allowService?: boolean;
}

type PickerState = { index: number; mode: 'terpasang' | 'stok' } | null;

const TIPE_OPTIONS: { value: TipePerbaikan; label: string; hint: string }[] = [
  { value: 'ganti', label: 'Ganti', hint: 'Umur di-reset penuh' },
  { value: 'service', label: 'Service', hint: 'Jadi jenis service' },
];

function SparepartPergantianSection({
  items,
  onChange,
  mesinList,
  defaultIdMesin,
  sumberDefault,
  namaMesinTiket,
  allowService = true,
}: Props) {
  const [picker, setPicker] = useState<PickerState>(null);

  const namaMesin = (id: number | null) =>
    mesinList.find((m) => m.id === id)?.nama_mesin ?? '-';

  const update = (index: number, patch: Partial<PergantianItem>) =>
    onChange(items.map((it, i) => (i === index ? { ...it, ...patch } : it)));

  const add = () => onChange([...items, newPergantianItem(defaultIdMesin)]);
  const remove = (index: number) =>
    onChange(items.filter((_, i) => i !== index));

  // Untuk picker: sparepart terpasang yang sudah dipilih baris lain, dan
  // pemakaian stok oleh baris lain
  const otherUsage = useMemo(() => {
    if (!picker) return { ids: new Set<number>(), stok: new Map() };
    const ids = new Set<number>();
    const stok = new Map<number, number>();
    items.forEach((it, i) => {
      if (i === picker.index) return;
      if (it.terpasang) ids.add(it.terpasang.id);
      if (it.pengganti)
        stok.set(it.pengganti.id, (stok.get(it.pengganti.id) ?? 0) + 1);
    });
    return { ids, stok };
  }, [items, picker]);

  const activeItem = picker ? items[picker.index] : null;

  return (
    <section className="rounded-xl border border-slate-200">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Pergantian Sparepart{' '}
            <span className="font-normal normal-case text-slate-400">
              (opsional)
            </span>
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {defaultIdMesin ? (
              <>
                Mesin default: <b>{namaMesin(defaultIdMesin)}</b>
                {sumberDefault === 'pemetaan'
                  ? ' (dari pemetaan mesin tahapan)'
                  : ' (sesuai nama mesin tiket)'}
                . Bisa diganti saat memilih sparepart.
              </>
            ) : (
              <>
                Mesin tiket <b>{namaMesinTiket || '-'}</b> belum dipetakan ke
                mesin maintenance. Pilih mesin saat memilih sparepart.
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={add}
          className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
        >
          <span className="text-sm leading-none">+</span> Tambah Sparepart
        </button>
      </header>

      {items.length === 0 ? (
        <p className="px-4 py-6 text-center text-xs text-slate-400">
          Tidak ada sparepart yang diganti atau di-service.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((it, i) => (
            <li key={it.key} className="space-y-3 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">
                    {i + 1}
                  </span>
                  {allowService && (
                    <div
                      role="radiogroup"
                      className="inline-flex overflow-hidden rounded-lg border border-slate-200"
                    >
                      {TIPE_OPTIONS.map((o) => (
                        <button
                          key={o.value}
                          type="button"
                          role="radio"
                          aria-checked={it.tipe === o.value}
                          title={o.hint}
                          onClick={() => update(i, { tipe: o.value })}
                          className={`px-3 py-1 text-xs font-semibold transition-colors ${
                            it.tipe === o.value
                              ? o.value === 'ganti'
                                ? 'bg-blue-600 text-white'
                                : 'bg-amber-500 text-white'
                              : 'bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <span className="text-[11px] text-slate-400">
                    Mesin: {namaMesin(it.idMesin)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => remove(i)}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                >
                  Hapus
                </button>
              </div>

              <div className="grid grid-cols-1 items-stretch gap-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                <SlotCard
                  label="Sparepart terpasang"
                  emptyText="Pilih sparepart di mesin"
                  onClick={() => setPicker({ index: i, mode: 'terpasang' })}
                >
                  {it.terpasang && (
                    <SlotDetail
                      kode={it.terpasang.kode}
                      nama={it.terpasang.nama_sparepart}
                      sub={it.terpasang.posisi_part}
                      grade={it.terpasang.grade_2}
                      right={
                        <SisaUmurBadge
                          sisa={it.terpasang.sisa_umur}
                          actual={it.terpasang.actual_umur}
                          jenis={it.terpasang.jenis_part}
                        />
                      }
                      rightLabel="Sisa umur"
                    />
                  )}
                </SlotCard>

                <div className="flex items-center justify-center text-slate-300">
                  <span className="rotate-90 text-lg md:rotate-0">→</span>
                </div>

                <SlotCard
                  label="Pengganti dari stok"
                  emptyText="Pilih sparepart pengganti"
                  onClick={() => setPicker({ index: i, mode: 'stok' })}
                >
                  {it.pengganti && (
                    <SlotDetail
                      kode={it.pengganti.kode}
                      nama={it.pengganti.nama_sparepart}
                      sub={it.pengganti.lokasi}
                      grade={it.pengganti.grade}
                      right={
                        <span className="font-semibold text-slate-800">
                          {it.pengganti.umur_sparepart != null
                            ? Number(
                                it.pengganti.umur_sparepart,
                              ).toLocaleString('id-ID')
                            : '-'}
                        </span>
                      }
                      rightLabel={`Umur · stok ${it.pengganti.stok}`}
                    />
                  )}
                </SlotCard>
              </div>
            </li>
          ))}
        </ul>
      )}

      {picker && activeItem && (
        <SparepartPicker<SparepartTerpasang | SparepartStok>
          mode={picker.mode}
          mesinList={mesinList}
          initialIdMesin={activeItem.idMesin ?? defaultIdMesin}
          disabledIds={picker.mode === 'terpasang' ? otherUsage.ids : undefined}
          stokTerpakai={picker.mode === 'stok' ? otherUsage.stok : undefined}
          onClose={() => setPicker(null)}
          onSelect={(item, idMesin) => {
            update(
              picker.index,
              picker.mode === 'terpasang'
                ? { terpasang: item as SparepartTerpasang, idMesin }
                : { pengganti: item as SparepartStok, idMesin },
            );
            setPicker(null);
          }}
        />
      )}
    </section>
  );
}

function SlotCard({
  label,
  emptyText,
  onClick,
  children,
}: {
  label: string;
  emptyText: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const filled = !!children;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group w-full min-w-0 rounded-lg border px-3 py-2 text-left transition-colors ${
        filled
          ? 'border-slate-200 bg-white hover:border-blue-300'
          : 'border-dashed border-blue-300 bg-blue-50/50 hover:bg-blue-50'
      }`}
    >
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
          {label}
        </span>
        {filled && (
          <span className="text-[10px] font-semibold text-blue-600 opacity-0 group-hover:opacity-100">
            Ganti pilihan
          </span>
        )}
      </div>
      {children ?? (
        <span className="text-xs font-semibold text-blue-600">
          + {emptyText}
        </span>
      )}
    </button>
  );
}

function SlotDetail({
  kode,
  nama,
  sub,
  grade,
  right,
  rightLabel,
}: {
  kode: string;
  nama: string;
  sub?: string;
  grade?: string;
  right: React.ReactNode;
  rightLabel: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold text-slate-800">{nama}</p>
        <p className="truncate text-[11px] text-slate-500">
          {kode || '-'}
          {sub ? ` · ${sub}` : ''}
        </p>
      </div>
      <div className="flex flex-shrink-0 items-start gap-3 text-right text-xs">
        <div>
          <p className="text-[10px] text-slate-400">Grade</p>
          <GradeBadge grade={grade} />
        </div>
        <div>
          <p className="text-[10px] text-slate-400">{rightLabel}</p>
          {right}
        </div>
      </div>
    </div>
  );
}

export default SparepartPergantianSection;
