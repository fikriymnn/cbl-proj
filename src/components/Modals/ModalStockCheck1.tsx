import { useEffect, useState } from 'react';
import axios from 'axios';
import FotoUpload from './analisisMtc/FotoUpload';
import SparepartPergantianSection from './analisisMtc/SparepartPergantianSection';
import { useMesinMtc } from './analisisMtc/useMesinMtc';
import {
  PergantianItem,
  toAnalisisPayload,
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
  uploadFoto,
  useFotoPreview,
  useMasterAnalisis,
} from './analisisMtc/formParts';

/**
 * Modal respon / analisis tiket maintenance OS2.
 *
 * - Respon baru: PUT /ticket/analisis/:id (termasuk pergantian sparepart)
 *   atau PUT /ticket/pending/:id
 * - Edit analisis: PUT /ticket/updateAnalisis/:id (tanpa sparepart)
 */

interface ProsesMtcInitial {
  id: number;
  kode_analisis_mtc: string | null;
  nama_analisis_mtc: string | null;
  jenis_analisis_mtc?: string | null;
  note_mtc: string | null;
  note_tindakan: string | null;
  note_analisis: string | null;
  skor_mtc: number;
  cara_perbaikan: string | null;
  unit: string | null;
  bagian_mesin: string | null;
  file: string | null;
}

interface ModalStockCheck1Props {
  children?: React.ReactNode;
  isOpen: boolean;
  onClose: () => void;
  onFinish: () => void;
  kendala: string;
  machineName: string;
  tgl: string | null;
  jam?: string;
  namaPemeriksa: string | undefined;
  no?: string;
  idTiket: number;
  idProses: number | undefined;
  kodeLkh: string;
  namaMesin: string;
  skor_mtc: number | undefined;
  jenis_perbaikan: string | null | undefined;
  unit: string | null | undefined;
  bagian: string | null | undefined;
  isEditMode?: boolean;
  editInitialData?: ProsesMtcInitial;
}

const ModalStockCheck1 = (props: ModalStockCheck1Props) =>
  props.isOpen ? <ModalAnalisisOs2 {...props} /> : null;

function ModalAnalisisOs2({
  children,
  onClose,
  onFinish,
  kendala,
  machineName,
  tgl,
  namaPemeriksa,
  idTiket,
  idProses,
  kodeLkh,
  namaMesin,
  skor_mtc,
  jenis_perbaikan,
  unit,
  bagian,
  isEditMode = false,
  editInitialData,
}: ModalStockCheck1Props) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const { kodeAnalisisList, skorList } = useMasterAnalisis();
  const mesin = useMesinMtc(namaMesin);

  const [kodeAnalisis, setKodeAnalisis] = useState<KodeAnalisis | null>(null);
  const [tipe, setTipe] = useState(''); // nama_skor atau 'pending'
  const [alasanPending, setAlasanPending] = useState('');
  const [analisaPenyebab, setAnalisaPenyebab] = useState(
    editInitialData?.note_mtc ?? '',
  );
  const [detailTindakan, setDetailTindakan] = useState(
    editInitialData?.note_tindakan ?? '',
  );
  const [unitMtc, setUnitMtc] = useState(editInitialData?.unit ?? '');
  const [bagianMtc, setBagianMtc] = useState(
    editInitialData?.bagian_mesin ?? '',
  );
  const [sparepart, setSparepart] = useState<PergantianItem[]>([]);
  const [foto, setFoto] = useState<File | null>(null);
  const fotoPreview = useFotoPreview(foto);

  const isPending = !isEditMode && tipe === PENDING;
  const skor = skorList.find((s) => s.nama_skor === tipe) ?? null;

  // Mode edit: isi pilihan setelah master termuat
  useEffect(() => {
    if (!isEditMode || !editInitialData) return;
    const kode = editInitialData.kode_analisis_mtc;
    if (kode)
      setKodeAnalisis(
        kodeAnalisisList.find((k) => k.kode_analisis === kode) ?? null,
      );
  }, [isEditMode, editInitialData, kodeAnalisisList]);

  useEffect(() => {
    if (isEditMode && editInitialData?.cara_perbaikan && skorList.length)
      setTipe(editInitialData.cara_perbaikan);
  }, [isEditMode, editInitialData, skorList]);

  async function handleClose() {
    // Respon baru yang ditutup tanpa disimpan → proses dibatalkan
    if (!isEditMode && skor_mtc !== 0 && jenis_perbaikan == null && idProses) {
      try {
        await axios.put(
          `${API}/ticket/delete/${idTiket}`,
          { id_proses: idProses },
          { withCredentials: true },
        );
        onFinish();
      } catch (err) {
        console.error(err);
      }
    }
    onClose();
  }

  function validate(): string | null {
    if (isPending && !alasanPending) return 'Pilih alasan pending.';
    if (!analisaPenyebab.trim()) return 'Analisa penyebab wajib diisi.';
    if (!detailTindakan.trim()) return 'Detail tindakan wajib diisi.';
    if (!unitMtc.trim()) return 'Unit wajib diisi.';
    if (!isEditMode && !isPending && sparepart.length > 0)
      return validatePergantian(sparepart);
    return null;
  }

  async function handleSubmit() {
    const msg = validate();
    if (msg) return setError(msg);

    setError('');
    setIsSubmitting(true);
    try {
      const fileName = foto ? await uploadFoto(foto) : null;
      const analisis = {
        id_proses: idProses,
        kode_analisis_mtc: kodeAnalisis?.kode_analisis,
        nama_analisis_mtc: kodeAnalisis?.nama_analisis,
        jenis_analisis_mtc: kodeAnalisis?.bagian_analisis,
        note_analisis: '',
        skor_mtc: skor?.skor,
        cara_perbaikan: skor?.nama_skor,
        note_mtc: analisaPenyebab,
        note_tindakan: detailTindakan,
        unit: unitMtc,
        bagian_mesin: bagianMtc,
        nama_mesin: namaMesin,
      };
      const opts = { withCredentials: true };

      if (isEditMode) {
        await axios.put(
          `${API}/ticket/updateAnalisis/${idTiket}`,
          { ...analisis, file: fileName ?? editInitialData?.file },
          opts,
        );
      } else if (isPending) {
        await axios.put(
          `${API}/ticket/pending/${idTiket}`,
          {
            id_proses: idProses,
            note_mtc: analisaPenyebab,
            alasan_pending: alasanPending,
            file: fileName,
          },
          opts,
        );
      } else {
        await axios.put(
          `${API}/ticket/analisis/${idTiket}`,
          { ...analisis, ...toAnalisisPayload(sparepart), file: fileName },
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
      title={isEditMode ? 'Edit Analisis Maintenance' : 'Respon Maintenance'}
      subtitle={
        isEditMode
          ? 'Mode edit: mengubah data proses yang sudah ada'
          : 'Isi analisis, tindakan, dan sparepart yang diganti'
      }
      subtitleTone={isEditMode ? 'warning' : 'muted'}
      isSubmitting={isSubmitting}
      error={error}
      submitLabel={isEditMode ? 'Simpan Perubahan' : 'Simpan'}
      submitTone={isEditMode ? 'amber' : 'blue'}
      onClose={handleClose}
      onSubmit={handleSubmit}
      extra={children}
    >
      <TiketInfo
        items={[
          ['Mesin', machineName],
          ['Tanggal', fmtTanggal(tgl)],
          ['Jam', fmtJam(tgl)],
          ['Pemeriksa', namaPemeriksa],
          ['Kendala', `${kodeLkh} — ${kendala}`],
          ['Unit / Bagian', `${unit ?? '-'} / ${bagian ?? '-'}`],
        ]}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="Kode MTC">
          <KodeAnalisisSelect
            list={kodeAnalisisList}
            value={kodeAnalisis}
            onChange={setKodeAnalisis}
          />
        </Field>
        <Field label="Tipe Maintenance">
          <TipeMaintenanceSelect
            list={skorList}
            value={tipe}
            onChange={setTipe}
            allowPending={!isEditMode}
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
        <Field label="Unit" required>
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

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="Analisa Penyebab" required>
          <textarea
            value={analisaPenyebab}
            onChange={(e) => setAnalisaPenyebab(e.target.value)}
            rows={4}
            className={`${inputCls} resize-none`}
            placeholder="Apa penyebab kendala ini?"
          />
        </Field>
        <Field label="Detail Tindakan" required>
          <textarea
            value={detailTindakan}
            onChange={(e) => setDetailTindakan(e.target.value)}
            rows={4}
            className={`${inputCls} resize-none`}
            placeholder="Tindakan perbaikan yang dilakukan..."
          />
        </Field>
      </div>

      {/* Pergantian sparepart: hanya saat respon baru, bukan pending */}
      {!isEditMode && !isPending && (
        <SparepartPergantianSection
          items={sparepart}
          onChange={setSparepart}
          mesinList={mesin.mesinList}
          defaultIdMesin={mesin.defaultIdMesin}
          sumberDefault={mesin.sumber}
          namaMesinTiket={namaMesin}
        />
      )}

      <Field label="Foto">
        <FotoUpload
          file={foto}
          previewUrl={fotoPreview}
          onChange={setFoto}
          onError={setError}
        />
      </Field>
    </ModalShell>
  );
}

export default ModalStockCheck1;
