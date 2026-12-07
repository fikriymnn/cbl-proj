import { useState } from 'react';
import axios from 'axios';
import SparepartPergantianSection from './analisisMtc/SparepartPergantianSection';
import { useMesinMtc } from './analisisMtc/useMesinMtc';
import {
  PergantianItem,
  toOs3SparepartPayload,
  validatePergantian,
} from './analisisMtc/sparepartTypes';
import {
  API,
  AlasanPendingPicker,
  Field,
  KodeAnalisis,
  KodeAnalisisSelect,
  ModalShell,
  PENDING,
  TiketInfo,
  TipeMaintenanceSelect,
  errorMessage,
  fmtJam,
  fmtTanggal,
  inputCls,
  useMasterAnalisis,
} from './analisisMtc/formParts';

/**
 * Modal respon / analisis tiket maintenance OS3 (PM).
 *
 * - Respon: PUT /ticketOs3/analisis/:id. Sparepart langsung diterapkan dan
 *   selalu dianggap "ganti" (tidak ada service, tidak ada verifikasi QC).
 * - Pending: PUT /ticketOs3/pending/:id
 */

interface ModalStockCheckOs3Props {
  children?: React.ReactNode;
  isOpen: boolean;
  onClose: () => void;
  onFinish: () => void;
  kendala?: string;
  machineName: string;
  tgl: string | null;
  jam?: string;
  namaPemeriksa: string | undefined;
  no?: string;
  idTiket: number;
  idProses: number | undefined;
  /** Point PM / sumber tiket */
  kodeLkh: string;
  namaMesin: string;
}

const ModalStockCheckOs3 = (props: ModalStockCheckOs3Props) =>
  props.isOpen ? <ModalAnalisisOs3 {...props} /> : null;

function ModalAnalisisOs3({
  children,
  onClose,
  onFinish,
  machineName,
  tgl,
  namaPemeriksa,
  idTiket,
  idProses,
  kodeLkh,
  namaMesin,
}: ModalStockCheckOs3Props) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const { kodeAnalisisList, skorList } = useMasterAnalisis();
  const mesin = useMesinMtc(namaMesin);

  const [kodeAnalisis, setKodeAnalisis] = useState<KodeAnalisis | null>(null);
  const [tipe, setTipe] = useState(''); // nama_skor atau 'pending'
  const [alasanPending, setAlasanPending] = useState('');
  const [catatan, setCatatan] = useState('');
  const [unitMtc, setUnitMtc] = useState('');
  const [bagianMtc, setBagianMtc] = useState('');
  const [sparepart, setSparepart] = useState<PergantianItem[]>([]);

  const isPending = tipe === PENDING;
  const skor = skorList.find((s) => s.nama_skor === tipe) ?? null;

  function validate(): string | null {
    if (isPending) {
      if (!alasanPending) return 'Pilih alasan pending.';
    } else {
      if (!kodeAnalisis) return 'Pilih kode MTC.';
      if (!skor) return 'Pilih tipe maintenance.';
    }
    if (!catatan.trim()) return 'Analisis penyebab & tindakan wajib diisi.';
    if (!isPending && sparepart.length > 0)
      return validatePergantian(sparepart);
    return null;
  }

  async function handleSubmit() {
    const msg = validate();
    if (msg) return setError(msg);

    setError('');
    setIsSubmitting(true);
    try {
      const opts = { withCredentials: true };
      if (isPending) {
        await axios.put(
          `${API}/ticketOs3/pending/${idTiket}`,
          {
            id_proses: idProses,
            note_mtc: catatan,
            alasan_pending: alasanPending,
          },
          opts,
        );
      } else {
        await axios.put(
          `${API}/ticketOs3/analisis/${idTiket}`,
          {
            id_proses: idProses,
            kode_analisis_mtc: kodeAnalisis!.kode_analisis,
            nama_analisis_mtc: kodeAnalisis!.nama_analisis,
            jenis_analisis_mtc: kodeAnalisis!.bagian_analisis,
            note_analisis: '',
            masalah_sparepart: toOs3SparepartPayload(sparepart),
            skor_mtc: skor!.skor,
            cara_perbaikan: skor!.nama_skor,
            note_mtc: catatan,
            unit: unitMtc,
            bagian_mesin: bagianMtc,
            nama_mesin: namaMesin,
          },
          opts,
        );
      }
      onClose();
      onFinish();
    } catch (err) {
      console.error(err);
      setError(errorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <ModalShell
      title="Respon Maintenance OS3"
      subtitle="Sparepart yang dipilih langsung diganti setelah disimpan"
      isSubmitting={isSubmitting}
      error={error}
      submitLabel="Simpan"
      onClose={onClose}
      onSubmit={handleSubmit}
      extra={children}
    >
      <TiketInfo
        items={[
          ['Mesin', machineName],
          ['Tanggal', fmtTanggal(tgl)],
          ['Jam', fmtJam(tgl)],
          ['Pemeriksa', namaPemeriksa],
          ['Point PM', kodeLkh],
        ]}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="Kode MTC" required={!isPending}>
          <KodeAnalisisSelect
            list={kodeAnalisisList}
            value={kodeAnalisis}
            onChange={setKodeAnalisis}
          />
        </Field>
        <Field label="Tipe Maintenance" required>
          <TipeMaintenanceSelect
            list={skorList}
            value={tipe}
            onChange={setTipe}
            allowPending
          />
        </Field>
      </div>

      {isPending && (
        <AlasanPendingPicker
          value={alasanPending}
          onChange={setAlasanPending}
        />
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="Unit">
          <input
            type="text"
            value={unitMtc}
            onChange={(e) => setUnitMtc(e.target.value)}
            className={inputCls}
            placeholder="Masukkan unit..."
          />
        </Field>
        <Field label="Bagian Mesin">
          <input
            type="text"
            value={bagianMtc}
            onChange={(e) => setBagianMtc(e.target.value)}
            className={inputCls}
            placeholder="Masukkan bagian mesin..."
          />
        </Field>
      </div>

      <Field label="Analisis Penyebab & Detail Tindakan" required>
        <textarea
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
          rows={4}
          className={`${inputCls} resize-none`}
          placeholder="Penyebab kendala dan tindakan yang dilakukan..."
        />
      </Field>

      {!isPending && (
        <SparepartPergantianSection
          items={sparepart}
          onChange={setSparepart}
          mesinList={mesin.mesinList}
          defaultIdMesin={mesin.defaultIdMesin}
          sumberDefault={mesin.sumber}
          namaMesinTiket={namaMesin}
          allowService={false}
        />
      )}
    </ModalShell>
  );
}

export default ModalStockCheckOs3;
