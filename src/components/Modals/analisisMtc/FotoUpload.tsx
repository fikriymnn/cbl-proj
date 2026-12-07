import { useState } from 'react';

const MAX_SIZE = 2 * 1024 * 1024;

interface Props {
  file: File | null;
  previewUrl: string | null;
  onChange: (file: File | null) => void;
  onError: (msg: string) => void;
}

/** Upload satu foto (drag & drop atau klik) dengan preview. */
function FotoUpload({ file, previewUrl, onChange, onError }: Props) {
  const [dragActive, setDragActive] = useState(false);

  const accept = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/'))
      return onError('Hanya file gambar yang diperbolehkan.');
    if (f.size > MAX_SIZE) return onError('Ukuran foto maksimal 2 MB.');
    onChange(f);
  };

  const dragProps = {
    onDragEnter: (e: React.DragEvent) => {
      e.preventDefault();
      setDragActive(true);
    },
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setDragActive(true);
    },
    onDragLeave: (e: React.DragEvent) => {
      e.preventDefault();
      setDragActive(false);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDragActive(false);
      accept(e.dataTransfer.files?.[0]);
    },
  };

  if (file && previewUrl) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-2">
        <img
          src={previewUrl}
          alt="Preview"
          className="h-14 w-14 flex-shrink-0 rounded-lg bg-white object-cover"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-slate-800">
            {file.name}
          </p>
          <p className="text-[11px] text-slate-500">
            {(file.size / 1024 / 1024).toFixed(2)} MB
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="rounded-lg px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-100"
        >
          Hapus
        </button>
      </div>
    );
  }

  return (
    <label
      {...dragProps}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-3 text-center transition-colors ${
        dragActive
          ? 'border-blue-400 bg-blue-50'
          : 'border-slate-300 hover:border-blue-300 hover:bg-blue-50'
      }`}
    >
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          accept(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <p className="text-xs text-slate-500">
        <span className="font-semibold text-blue-600">Klik</span> atau drag &
        drop foto
      </p>
      <p className="text-[11px] text-slate-400">PNG / JPG, maks. 2 MB</p>
    </label>
  );
}

export default FotoUpload;
