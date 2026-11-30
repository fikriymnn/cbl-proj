import React from 'react';

// Density per warna di pengecekan periode cetak
// (lihat frontend-density-cetak-periode.md)

export interface DensityRow {
  color_name: string;
  /** disimpan sebagai string selama diedit, dikonversi ke angka saat kirim */
  density: string;
}

/**
 * Gabungkan warna depan + belakang, buang awalan jumlah warna ("3 - "),
 * isian kosong / "-", dan nama yang dobel.
 * parseWarna("3 - BLACK, TC 3906, TC 0607, , , , ,") -> ["BLACK","TC 3906","TC 0607"]
 */
export const parseWarna = (...sumber: (string | null | undefined)[]) => {
  const hasil: string[] = [];
  for (const teks of sumber) {
    if (!teks || teks.trim() === '-') continue;
    const tanpaJumlah = teks.replace(/^\s*\d+\s*-\s*/, '');
    for (const bagian of tanpaJumlah.split(',')) {
      const nama = bagian.trim();
      if (nama && nama !== '-' && !hasil.includes(nama)) hasil.push(nama);
    }
  }
  return hasil;
};

/** Isi awal form: density tersimpan, kalau belum ada dari daftar warna JO. */
export function initialDensityRows(point: any, inspeksi: any): DensityRow[] {
  const saved: any[] = point?.inspeksi_cetak_periode_density ?? [];
  if (saved.length > 0) {
    return saved.map((d) => ({
      color_name: d.color_name ?? '',
      density: d.density == null ? '' : String(d.density),
    }));
  }
  return parseWarna(inspeksi?.warna_depan, inspeksi?.warna_belakang).map(
    (w) => ({ color_name: w, density: '' }),
  );
}

/**
 * Siapkan data_density untuk dikirim. Baris dengan density kosong dibuang.
 * Return { data } atau { error } kalau ada isian yang tidak valid.
 */
export function buildDataDensity(
  rows: DensityRow[],
): { data: { color_name: string; density: number }[] } | { error: string } {
  const data: { color_name: string; density: number }[] = [];
  for (const r of rows) {
    const raw = (r.density ?? '').trim();
    if (!raw) continue;
    const name = (r.color_name ?? '').trim();
    if (!name) {
      return { error: `Nama warna wajib diisi untuk density ${raw}` };
    }
    const num = Number(raw.replace(',', '.'));
    if (!isFinite(num)) {
      return { error: `Density untuk warna ${name} harus berupa angka` };
    }
    data.push({ color_name: name, density: num });
  }
  return { data };
}

const fmtDensity = (v: any) =>
  v == null || v === '' ? '-' : Number(v).toString();

// ─── Form edit (pengecekan on progress) ──────────────────────────────────────
export function DensityEditor({
  rows,
  onChange,
}: {
  rows: DensityRow[];
  onChange: (rows: DensityRow[]) => void;
}) {
  const update = (i: number, key: keyof DensityRow, value: string) => {
    const next = rows.map((r, idx) => (idx === i ? { ...r, [key]: value } : r));
    onChange(next);
  };
  const remove = (i: number) => onChange(rows.filter((_, idx) => idx !== i));
  const add = () => onChange([...rows, { color_name: '', density: '' }]);

  return (
    <div className="border-t border-gray-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-lg font-semibold text-gray-800">
          Density <span className="text-sm font-normal text-gray-400">(opsional)</span>
        </h3>
      </div>
      <div className="max-w-xl">
        <table className="w-full text-sm border border-gray-200 rounded-md overflow-hidden">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2 text-left font-semibold text-gray-600">
                Warna
              </th>
              <th className="px-3 py-2 text-left font-semibold text-gray-600 w-36">
                Density
              </th>
              <th className="px-3 py-2 w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-3 text-center text-gray-400">
                  Belum ada warna. Klik "Tambah warna".
                </td>
              </tr>
            )}
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="px-3 py-1.5">
                  <input
                    type="text"
                    value={r.color_name}
                    onChange={(e) => update(i, 'color_name', e.target.value)}
                    placeholder="Nama warna"
                    className="w-full p-1.5 border border-gray-300 rounded-md focus:border-blue-500 focus:outline-none"
                  />
                </td>
                <td className="px-3 py-1.5">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={r.density}
                    onChange={(e) => update(i, 'density', e.target.value)}
                    placeholder="0.00"
                    className="w-full p-1.5 border border-gray-300 rounded-md focus:border-blue-500 focus:outline-none"
                  />
                </td>
                <td className="px-2 py-1.5 text-center">
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    title="Hapus baris"
                    className="w-7 h-7 rounded-md text-red-500 hover:bg-red-50 font-bold"
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex items-center justify-between mt-2">
          <button
            type="button"
            onClick={add}
            className="px-3 py-1.5 text-sm font-semibold text-blue-600 border border-blue-200 rounded-md hover:bg-blue-50"
          >
            + Tambah warna
          </button>
          <span className="text-xs text-gray-400">
            Baris dengan density kosong tidak disimpan
          </span>
        </div>
      </div>
    </div>
  );
}

// ─── Tampilan read-only (pengecekan selesai / history) ───────────────────────
export function DensityView({ items }: { items: any[] }) {
  if (!items || items.length === 0) {
    return (
      <div className="border-t border-gray-200 px-4 py-3 text-sm text-gray-400">
        Density: -
      </div>
    );
  }
  return (
    <div className="border-t border-gray-200 px-4 py-3">
      <div className="text-sm font-semibold text-gray-700 mb-2">Density</div>
      <div className="flex flex-wrap gap-2">
        {items.map((d: any, i: number) => (
          <div
            key={d.id ?? i}
            className="flex items-center gap-2 border border-gray-200 rounded-md px-3 py-1.5 bg-white text-sm"
          >
            <span className="text-gray-600">{d.color_name}</span>
            <span className="font-bold text-gray-800">
              {fmtDensity(d.density)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Rekap: warna × pengecekan ke-1, ke-2, ... ──────────────────────────────
export function DensitySummaryTable({ points }: { points: any[] }) {
  const list = points ?? [];
  const colors: string[] = [];
  list.forEach((p) =>
    (p.inspeksi_cetak_periode_density ?? []).forEach((d: any) => {
      if (!colors.includes(d.color_name)) colors.push(d.color_name);
    }),
  );
  if (colors.length === 0) return null;

  const valueOf = (p: any, color: string) =>
    (p.inspeksi_cetak_periode_density ?? []).find(
      (d: any) => d.color_name === color,
    )?.density;

  return (
    <div className="border-8 border-blue-100 bg-white mt-4">
      <div className="px-4 py-4">
        <h3 className="text-blue-700 text-md font-bold mb-3">
          Rekap Density per Periode
        </h3>
        <div className="overflow-x-auto">
          <table className="text-sm border border-gray-200 min-w-max">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-2 text-left font-semibold text-gray-600 sticky left-0 bg-gray-50">
                  Warna
                </th>
                {list.map((_, i) => (
                  <th
                    key={i}
                    className="px-3 py-2 text-center font-semibold text-gray-600"
                  >
                    Periode {i + 1}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {colors.map((c) => (
                <tr key={c}>
                  <td className="px-3 py-2 font-medium text-gray-700 sticky left-0 bg-white">
                    {c}
                  </td>
                  {list.map((p, i) => (
                    <td key={i} className="px-3 py-2 text-center text-gray-800">
                      {fmtDensity(valueOf(p, c))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
