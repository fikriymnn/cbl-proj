import React, { useEffect } from 'react';
import { temuanColor, temuanLabel } from '../../../../../utils/qc/wasteSources';

// Komponen tampilan kecil untuk halaman Rekap Waste QC.

export const TH =
  'whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500';
export const TD =
  'border-b border-slate-100 px-3 py-2 align-top text-sm text-slate-700';
export const TD_NUM = `${TD} text-right font-semibold tabular-nums text-slate-900`;

export const fmtNum = (v: any) => {
  const n = Number(v);
  if (v === null || v === undefined || v === '' || isNaN(n)) return '-';
  return n.toLocaleString('id-ID', { maximumFractionDigits: 2 });
};

export const sortDesc = (arr: any[] | undefined, field: string) =>
  [...(arr || [])].sort(
    (a, b) => (Number(b?.[field]) || 0) - (Number(a?.[field]) || 0),
  );

export function DataTable({
  headers,
  numericCols = [],
  children,
}: {
  headers: string[];
  /** index kolom yang rata kanan */
  numericCols?: number[];
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th
                key={h}
                className={`${TH} ${
                  numericCols.includes(i) ? 'text-right' : ''
                }`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function TemuanBadge({ temuan }: { temuan?: string | null }) {
  if (!temuan) return <span className="text-slate-400">-</span>;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700">
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: temuanColor(temuan) }}
      />
      {temuanLabel(temuan)}
    </span>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <svg
        className="mb-3 h-10 w-10 text-slate-300"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M9 17v-6h13M9 7h13M3 7h.01M3 12h.01M3 17h.01"
        />
      </svg>
      <p className="text-sm font-semibold text-slate-600">{title}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export function StatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
        {value}
      </p>
      {hint && <p className="mt-0.5 text-[11px] text-slate-400">{hint}</p>}
    </div>
  );
}

export function SectionCard({
  title,
  subtitle,
  right,
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
        {right}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

/** Modal dengan header tetap, isi bisa di-scroll; tutup via Esc / klik luar. */
export function Modal({
  title,
  subtitle,
  headerRight,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-800">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-4">
            {headerRight}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Tutup"
            >
              ✕
            </button>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto bg-slate-50/60 px-6 py-5">
          {children}
        </div>
      </div>
    </div>
  );
}
