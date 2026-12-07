// Badge kecil yang dipakai di pergantian sparepart & monitoring sparepart.

export function GradeBadge({ grade }: { grade?: string | null }) {
  if (!grade) return <span className="text-slate-400">-</span>;
  return (
    <span className="inline-flex min-w-[24px] justify-center rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-700">
      {grade}
    </span>
  );
}

/**
 * Sisa umur sparepart. Bisa negatif (sudah lewat umur), jangan dipaksa 0.
 * Merah = lewat umur, kuning = tinggal ≤ 10% dari umur aktual.
 */
export function SisaUmurBadge({
  sisa,
  actual,
  jenis,
}: {
  sisa: number | null | undefined;
  actual?: number | null;
  jenis?: string | null;
}) {
  if (jenis === 'service')
    return <span className="text-[11px] italic text-slate-400">Service</span>;
  if (sisa == null) return <span className="text-slate-400">-</span>;

  const value = Number(sisa);
  const lewat = value < 0;
  const hampir = !lewat && !!actual && value <= Number(actual) * 0.1;
  const cls = lewat
    ? 'text-red-600'
    : hampir
    ? 'text-amber-600'
    : 'text-slate-800';

  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold ${cls}`}>
      {value.toLocaleString('id-ID')}
      {lewat && (
        <span className="rounded bg-red-100 px-1 py-0.5 text-[10px] font-bold text-red-700">
          Lewat umur
        </span>
      )}
    </span>
  );
}
