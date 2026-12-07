// JOPPICCreateModal.tsx
import axios, { AxiosResponse } from 'axios';
import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import {
  JOFormData,
  JOTipeOption,
  MountingData,
  SOData,
} from '../types/jo.types';
import {
  BasicInfoSection,
  InsheetCalculationSection,
  MountingSection,
  ProductionDetailsSection,
} from './JOPPICFormSections';
import {
  calculateInsheetFromQty as calcInsheet,
  applyManualTotalInsheet,
  deriveQtyFromInsheet,
  emptyInsheetValues,
  getDistributionErrors,
  rebuildDualSplit,
  resetDistribution,
  setSideDistribution,
  setSingleDistribution,
  DistributionKey,
  DistributionSide,
  InsheetValues,
} from './insheetCalculation';
// NEW: modal untuk menampilkan Next JO
import JONextModal, { NextJOItem } from './JONextModal';

// Extend MountingData to include the JO mounting reference
interface ExtendedMountingData extends MountingData {
  _joMountingRef?: any;
}

// NEW: IO data shape returned by /marketing/ioSendProofJo
interface IOProofData {
  id: number;
  no_io: string;
  id_io: number;
  customer: string;
  produk: string;
  id_customer: number;
  id_produk: number;
  tgl_pengiriman?: string;
  alamat_pengiriman?: string;
  ada_standar_warna?: string;
  status_produk?: string;
  /** qty proof yang dikirim marketing saat "Send Proof" di IO */
  qty_send_proof?: number | null;
  io_mounting?: Array<{ tahapan: TahapanItem[] }>;
}

interface TahapanItem {
  id: number;
  id_drying_time: number | null;
  id_setting_kapasitas: number | null;
  nama_mesin: string;
  nama_proses: string;
}

// NEW: response shape of GET /ppic/joFrekuensi
interface FrekuensiInfo {
  jumlah_jo: number;
  frekuensi: number;
}

interface JOPPICCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  tipeJO: JOTipeOption;
  editMode?: boolean;
  editJOId?: number | null;
  // NEW: 'SO' | 'IO' — only relevant when tipeJO === 'JO PROOF'
  proofSourceType?: 'SO' | 'IO';
}

// ── Helper: compute block reasons from a list of tahapan arrays ──────────────
const getCreateBlockReasons = (
  allTahapan: TahapanItem[],
  spesifikasi?: string,
): string[] => {
  const reasons: string[] = [];
  if (!spesifikasi?.trim()) {
    reasons.push('Spesifikasi belum diisi pada mounting');
  }
  if (allTahapan.length === 0) {
    reasons.push('Tahapan belum diset');
  } else {
    if (allTahapan.some((t) => t.id_drying_time === null)) {
      reasons.push('Drying time belum diset pada tahapan');
    }
    if (allTahapan.some((t) => t.id_setting_kapasitas === null)) {
      reasons.push('Kapasitas belum diset pada tahapan');
    }
  }
  return reasons;
};

const formatTanggalID = (value?: string): string => {
  if (!value) return '-';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

// ── NEW: Helper Next JO ──────────────────────────────────────────────────────
const normalizeNoJO = (v?: string): string =>
  (v || '').replace(/\s+/g, '').toUpperCase();

// Cek apakah dua nomor JO dianggap sama.
// - Format lengkap sama persis → sama
// - Kalau salah satu tidak punya "/", bandingkan bagian dasarnya saja
//   (mis. "JO-00001" vs "JO-00001/06/2026")
const isSameNoJO = (a?: string, b?: string): boolean => {
  const x = normalizeNoJO(a);
  const y = normalizeNoJO(b);
  if (!x || !y) return false;
  if (x === y) return true;
  if (!x.includes('/') || !y.includes('/')) {
    return x.split('/')[0] === y.split('/')[0];
  }
  return false;
};

// Bersihkan daftar Next JO: buang kosong, no_jo sendiri, dan duplikat.
const sanitizeNextJO = (value?: string, currentNoJO?: string): string => {
  if (!value) return '';
  const seen = new Set<string>();

  return value
    .split(',')
    .map((s) => s.trim())
    .filter((no) => {
      if (!no || no === '-') return false; // ← tambah pengecekan '-'
      if (currentNoJO && isSameNoJO(no, currentNoJO)) return false;
      const key = normalizeNoJO(no);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(', ');
};

const JOPPICCreateModal: React.FC<JOPPICCreateModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  tipeJO,
  editMode = false,
  editJOId = null,
  proofSourceType = 'SO',
}) => {
  const [loading, setLoading] = useState(false);
  const [loadingMounting, setLoadingMounting] = useState(false);
  const [soData, setSOData] = useState<SOData[]>([]);
  // NEW: IO proof list
  const [ioProofData, setIOProofData] = useState<IOProofData[]>([]);
  const [mountingData, setMountingData] = useState<ExtendedMountingData[]>([]);
  const [selectedMounting, setSelectedMounting] = useState<number | null>(null);
  const [jumlahJO, setJumlahJO] = useState<number>(0);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [isManualInsheetEdit, setIsManualInsheetEdit] = useState(false);

  const [isInitialEditLoad, setIsInitialEditLoad] = useState(false);
  const [originalQty, setOriginalQty] = useState<number>(0);
  const [hasQtyBeenEdited, setHasQtyBeenEdited] = useState(false);

  // NEW: block reasons for create JO
  const [createBlockReasons, setCreateBlockReasons] = useState<string[]>([]);

  // NEW: FG (Finish Good) warehouse stock info, fetched by id_io
  const [gudangFGStock, setGudangFGStock] = useState<{
    total_qty: number;
    data: any[];
  } | null>(null);
  const [loadingGudangFG, setLoadingGudangFG] = useState(false);

  // NEW: frekuensi info (GET /ppic/joFrekuensi)
  const [frekuensiInfo, setFrekuensiInfo] = useState<FrekuensiInfo | null>(
    null,
  );
  const [loadingFrekuensi, setLoadingFrekuensi] = useState(false);

  // NEW: modal Next JO (GET /ppic/joNext)
  const [showNextJOModal, setShowNextJOModal] = useState(false);

  // Determine if this modal is in "IO proof" mode
  const isIOProofMode =
    tipeJO === 'JO PROOF' && proofSourceType === 'IO' && !editMode;

  const initialFormData: Partial<JOFormData> = {
    id_io: 0,
    id_so: 0,
    id_customer: 0,
    id_produk: 0,
    no_jo: '',
    no_io: '',
    no_so: '',
    customer: '',
    status_produk: '',
    no_po_customer: '',
    produk: '',
    status_kalkulasi: '',
    status_jo: '',
    stok_fg: 0,
    qty: 0,
    qty_druk: 0,
    qty_lp: 0,
    po_qty: 0,
    spesifikasi: '',
    keterangan_pengerjaan: '',
    toleransi: '',
    alamat_pengiriman: '',
    tgl_kirim: new Date().toISOString().split('T')[0],
    standar_warna: '',
    tipe_jo: tipeJO,
    // NEW
    frekuensi: 1,
    next_jo: '',
    jo_mounting: [],
  };

  const [formData, setFormData] =
    useState<Partial<JOFormData>>(initialFormData);
  const [ketentuanInsheetData, setKetentuanInsheetData] = useState<any[]>([]);
  const [prosesInsheetData, setProsesInsheetData] = useState<any[]>([]);
  // ── Insheet values now come from the shared dual/single formula util ──────
  const [insheetValues, setInsheetValues] = useState<InsheetValues>(
    emptyInsheetValues(),
  );

  // ── Auto-calculate qty ────────────────────────────────────────────────────
  useEffect(() => {
    if (editMode && (!hasQtyBeenEdited || isInitialEditLoad)) return;
    if (!editMode && isInitialEditLoad) return;

    const calculatedQty = Math.max(
      0,
      (formData.po_qty || 0) - (formData.stok_fg || 0),
    );
    if (calculatedQty !== formData.qty) {
      setFormData((prev) => ({ ...prev, qty: calculatedQty }));
    }
  }, [formData.po_qty, formData.stok_fg]);

  // ── Auto-calculate insheet ────────────────────────────────────────────────
  useEffect(() => {
    if (editMode && (!hasQtyBeenEdited || isInitialEditLoad)) return;
    if (!editMode && isInitialEditLoad) return;
    if (isManualInsheetEdit) return;

    if (selectedMounting && formData.qty) {
      const mounting = mountingData.find((m) => m.id === selectedMounting);
      if (mounting) {
        calculateInsheetFromQty(formData.qty, mounting);
      }
    }
  }, [formData.qty, selectedMounting]);

  useEffect(() => {
    if (isManualInsheetEdit) {
      const timer = setTimeout(() => setIsManualInsheetEdit(false), 100);
      return () => clearTimeout(timer);
    }
  }, [isManualInsheetEdit]);

  useEffect(() => {
    if (formData.id_so || formData.id_io || selectedMounting) {
      setHasUnsavedChanges(true);
    }
  }, [formData.id_so, formData.id_io, selectedMounting]);

  // NEW: no_jo bisa berubah setelah next_jo terisi (mis. nomor JO baru selesai
  // di-generate). Saat no_jo berubah, bersihkan lagi next_jo agar tidak
  // memuat no_jo sendiri.
  useEffect(() => {
    if (!formData.no_jo) return;
    setFormData((prev) => {
      if (!prev.next_jo) return prev;
      const cleaned = sanitizeNextJO(prev.next_jo, prev.no_jo);
      return cleaned === prev.next_jo ? prev : { ...prev, next_jo: cleaned };
    });
  }, [formData.no_jo]);

  useEffect(() => {
    if (!isOpen) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
        return '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isOpen, hasUnsavedChanges]);

  // ── calculateInsheetFromQty (delegates to shared util; picks single/dual) ──
  const calculateInsheetFromQty = (qty: number, mounting: MountingData) => {
    const result = calcInsheet(
      qty,
      mounting,
      ketentuanInsheetData,
      prosesInsheetData,
    );
    setFormData((prev) => ({
      ...prev,
      qty_druk: result.jumlah_druk,
      qty_lp: result.jumlah_lp,
    }));
    setInsheetValues(result);
  };

  useEffect(() => {
    if (isOpen) {
      fetchKetentuanInsheet();
      fetchProsesInsheet();

      if (!editMode) {
        // ← only fetch/generate JO number on create
        fetchJumlahJO();
      }

      if (isIOProofMode) {
        fetchIOProofData();
      } else {
        fetchSOData();
      }
    }
  }, [isOpen]);

  useEffect(() => {
    if (!editMode) {
      generateJONumber();
    }
  }, [jumlahJO]);

  // ── Fetch SO data ─────────────────────────────────────────────────────────
  const fetchSOData = async (): Promise<void> => {
    const url = `${import.meta.env.VITE_API_LINK}/marketing/so`;
    try {
      setLoading(true);
      const res: AxiosResponse = await axios.get(url, {
        params: {
          is_jo_done: false,
          is_so_kanban: false,
          ...(tipeJO === 'JO PROOF' && { status_produk: 'proof' }),
        },
        withCredentials: true,
      });
      setSOData(res.data.data || []);
    } catch (error) {
      console.error('Error fetching SO data:', error);
      setSOData([]);
    } finally {
      setLoading(false);
    }
  };

  // NEW: Fetch IO proof list
  const fetchIOProofData = async (): Promise<void> => {
    const url = `${import.meta.env.VITE_API_LINK}/marketing/ioSendProofJo`;
    try {
      setLoading(true);
      const res: AxiosResponse = await axios.get(url, {
        withCredentials: true,
      });
      setIOProofData(res.data.data || []);
    } catch (error) {
      console.error('Error fetching IO proof data:', error);
      setIOProofData([]);
    } finally {
      setLoading(false);
    }
  };

  // ── Generate JO number ────────────────────────────────────────────────────
  const generateJONumber = () => {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    const nextNumber = String(jumlahJO + 1).padStart(5, '0');
    const suffix = tipeJO === 'JO PROOF' ? '-P' : '';
    setFormData((prev) => ({
      ...prev,
      no_jo: `JO-${nextNumber}/${month}/${year}${suffix}`,
    }));
  };

  const fetchJumlahJO = async (): Promise<void> => {
    const url = `${import.meta.env.VITE_API_LINK}/ppic/joJumlahData`;
    try {
      const res: AxiosResponse = await axios.get(url, {
        withCredentials: true,
      });
      const totalData =
        tipeJO === 'JO PROOF'
          ? res.data.total_data_proof ?? 0
          : res.data.total_data ?? 0;
      setJumlahJO(totalData);

      const now = new Date();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = now.getFullYear();
      const nextNumber = String(totalData + 1).padStart(5, '0');
      const suffix = tipeJO === 'JO PROOF' ? '-P' : '';
      setFormData((prev) => ({
        ...prev,
        no_jo: `JO-${nextNumber}/${month}/${year}${suffix}`,
      }));
    } catch (error) {
      console.error('Error fetching jumlah JO:', error);
      setJumlahJO(0);
      const now = new Date();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = now.getFullYear();
      const suffix = tipeJO === 'JO PROOF' ? '-P' : '';
      setFormData((prev) => ({
        ...prev,
        no_jo: `JO-00001/${month}/${year}${suffix}`,
      }));
    }
  };

  // ── NEW: Fetch frekuensi JO ───────────────────────────────────────────────
  // Frekuensi dihitung dari id_io (create maupun edit).
  const fetchFrekuensi = async (params: { id_io: number }): Promise<void> => {
    if (!params.id_io) return;
    const url = `${import.meta.env.VITE_API_LINK}/ppic/joFrekuensi`;
    try {
      setLoadingFrekuensi(true);
      const res: AxiosResponse = await axios.get(url, {
        params,
        withCredentials: true,
      });
      if (res.data?.succes || res.data?.success) {
        const info: FrekuensiInfo = {
          jumlah_jo: res.data.jumlah_jo ?? 0,
          frekuensi: res.data.frekuensi ?? 0,
        };
        setFrekuensiInfo(info);
        // frekuensi ikut dikirim saat create / update
        setFormData((prev) => ({ ...prev, frekuensi: info.frekuensi }));
      }
    } catch (error) {
      console.error(
        'Error fetching frekuensi JO:',
        (error as any)?.response?.data || error,
      );
      setFrekuensiInfo(null);
    } finally {
      setLoadingFrekuensi(false);
    }
  };

  // ── Fetch Next JO → return teks yang SUDAH difilter ───────────────────────
  // Setiap item dari API dicek berdasarkan nomor JO-nya:
  // kalau no_jo-nya sama dengan no_jo JO yang sedang dibuat/diedit, dibuang.
  // Return null kalau request gagal (supaya caller bisa fallback).
  const fetchNextJOText = async (
    idIO: number,
    tglKirim: string,
    excludeNoJO?: string,
  ): Promise<string | null> => {
    if (!idIO || !tglKirim) return null;
    const url = `${import.meta.env.VITE_API_LINK}/ppic/joNext`;
    try {
      const res: AxiosResponse = await axios.get(url, {
        params: { id_io: idIO, tgl_kirim: tglKirim },
        withCredentials: true,
      });
      const list: any[] = res.data?.data || [];
      const raw = list
        .filter((item) => {
          if (!item?.no_jo) return false;
          // buang kalau nomornya sama dengan no_jo JO ini
          if (excludeNoJO && isSameNoJO(item.no_jo, excludeNoJO)) return false;
          return true;
        })
        .map((item) => item.no_jo)
        .join(', ');
      return sanitizeNextJO(raw, excludeNoJO);
    } catch (error) {
      console.error('Error fetching next JO:', error);
      return null;
    }
  };

  // Ambil Next JO lalu isi ke form.
  const fetchNextJO = async (
    idIO: number,
    tglKirim: string,
    noJO?: string,
  ): Promise<void> => {
    if (!idIO || !tglKirim) return;
    const text = await fetchNextJOText(idIO, tglKirim, noJO);
    if (text === null) return;
    setFormData((prev) => ({
      ...prev,
      next_jo: sanitizeNextJO(text, noJO || prev.no_jo),
    }));
  };

  // ── Fetch mounting ────────────────────────────────────────────────────────
  const fetchMountingData = async (idIO: number): Promise<void> => {
    const url = `${import.meta.env.VITE_API_LINK}/marketing/io/${idIO}`;
    try {
      setLoadingMounting(true);
      const res: AxiosResponse = await axios.get(url, {
        withCredentials: true,
      });
      if (res.data.data && res.data.data.io_mounting) {
        setMountingData(res.data.data.io_mounting || []);
        setSelectedMounting(null);
        setInsheetValues(emptyInsheetValues());
      }
    } catch (error) {
      console.error('Error fetching mounting data:', error);
      setMountingData([]);
      setSelectedMounting(null);
    } finally {
      setLoadingMounting(false);
    }
  };

  // NEW: Fetch FG (Finish Good) warehouse stock by IO id — for stock checking
  const fetchGudangFGByIdIO = async (idIO: number): Promise<void> => {
    const url = `${import.meta.env.VITE_API_LINK}/fg/gudangFinishGoodByIdIo`;
    try {
      setLoadingGudangFG(true);
      const res: AxiosResponse = await axios.get(url, {
        params: { id_io: idIO },
        withCredentials: true,
      });
      console.log('Gudang FG by ID IO response:', res.data);

      const totalQty = res.data?.total_qty ?? 0;
      setGudangFGStock({
        total_qty: totalQty,
        data: res.data?.data || [],
      });

      // Auto-fill Stock FG on create mode only — user can still edit it
      // afterwards. In edit mode we leave the saved value untouched and let
      // the user apply it manually via the "Gunakan" button.
      if (!editMode) {
        setFormData((prev) => ({ ...prev, stok_fg: totalQty }));
      }
    } catch (error) {
      console.error('Error fetching gudang FG by ID IO:', error);
      setGudangFGStock(null);
    } finally {
      setLoadingGudangFG(false);
    }
  };

  // NEW: manually (re)apply the fetched gudang FG total_qty into Stock FG
  const applyGudangFGStock = () => {
    if (!gudangFGStock) return;
    setFormData((prev) => ({ ...prev, stok_fg: gudangFGStock.total_qty }));
    if (editMode) setHasQtyBeenEdited(true);
  };

  const fetchCustomerData = async (idCus: number): Promise<void> => {
    const url = `${
      import.meta.env.VITE_API_LINK
    }/master/marketing/customer/${idCus}`;
    try {
      const res: AxiosResponse = await axios.get(url, {
        withCredentials: true,
      });
      if (res.data.data) {
        const customer = res.data.data;
        setFormData((prev) => ({
          ...prev,
          id_customer: customer.id || 0,
          toleransi: customer.toleransi_pengiriman || '',
        }));
      }
    } catch (error) {
      console.error('Error fetching customer data:', error);
    }
  };

  const fetchKetentuanInsheet = async (): Promise<void> => {
    try {
      const res: AxiosResponse = await axios.get(
        `${import.meta.env.VITE_API_LINK}/master/ketentuanInsheet`,
        { withCredentials: true },
      );
      setKetentuanInsheetData(res.data.data || []);
    } catch (error) {
      setKetentuanInsheetData([]);
    }
  };

  const fetchProsesInsheet = async (): Promise<void> => {
    try {
      const res: AxiosResponse = await axios.get(
        `${import.meta.env.VITE_API_LINK}/master/prosesInsheet`,
        { withCredentials: true },
      );
      setProsesInsheetData(res.data.data || []);
    } catch (error) {
      setProsesInsheetData([]);
    }
  };

  const fetchIOMountingWithTahapan = async (
    idIO: number,
  ): Promise<MountingData[]> => {
    try {
      const res: AxiosResponse = await axios.get(
        `${import.meta.env.VITE_API_LINK}/marketing/io/${idIO}`,
        { withCredentials: true },
      );
      if (res.data.data?.io_mounting) return res.data.data.io_mounting || [];
      return [];
    } catch (error) {
      return [];
    }
  };

  // ── fetchJODetail (edit mode) ─────────────────────────────────────────────
  const fetchJODetail = async (joId: number): Promise<void> => {
    const url = `${import.meta.env.VITE_API_LINK}/ppic/jo/${joId}`;
    try {
      setLoading(true);
      setIsInitialEditLoad(true);
      const res: AxiosResponse = await axios.get(url, {
        withCredentials: true,
      });

      if (res.data.data) {
        const joDetail = res.data.data;
        setOriginalQty(joDetail.qty || 0);

        setFormData({
          id_io: joDetail.id_io,
          id_jo: joDetail.id,
          id_so: joDetail.id_so,
          id_customer: joDetail.id_customer,
          id_produk: joDetail.id_produk,
          no_jo: joDetail.no_jo,
          no_io: joDetail.no_io,
          no_so: joDetail.no_so,
          customer: joDetail.customer,
          produk: joDetail.produk,
          status_kalkulasi: joDetail.status_kalkulasi,
          status_jo: joDetail.status_jo,
          status_produk: joDetail.status_produk,
          stok_fg: joDetail.stok_fg || 0,
          qty: joDetail.qty || 0,
          qty_druk: joDetail.qty_druk || 0,
          qty_lp: joDetail.qty_lp || 0,
          po_qty: joDetail.po_qty || 0,
          spesifikasi: joDetail.spesifikasi || '',
          keterangan_pengerjaan: joDetail.keterangan_pengerjaan || '',
          toleransi: joDetail.toleransi || '',
          alamat_pengiriman: joDetail.alamat_pengiriman || '',
          tgl_kirim: joDetail.tgl_kirim
            ? joDetail.tgl_kirim.split('T')[0]
            : new Date().toISOString().split('T')[0],
          standar_warna: joDetail.standar_warna || '',
          tipe_jo: joDetail.tipe_jo,
          no_po_customer:
            joDetail.so?.no_po_customer || joDetail.no_po_customer || '',
          // NEW: frekuensi & next_jo tersimpan (frekuensi akan di-refresh dari API)
          // next_jo yang tersimpan juga dibersihkan dari no_jo sendiri
          frekuensi: joDetail.frekuensi ?? 1,
          next_jo: sanitizeNextJO(joDetail.next_jo || '', joDetail.no_jo),
          jo_mounting: joDetail.jo_mounting || [],
        });

        // NEW: ambil info frekuensi berdasarkan id_io
        fetchFrekuensi({ id_io: joDetail.id_io });
        // NEW: refresh Next JO (teks) berdasarkan IO + tgl kirim,
        // dengan membuang no_jo JO ini sendiri
        if (joDetail.id_io && joDetail.tgl_kirim) {
          fetchNextJO(
            joDetail.id_io,
            joDetail.tgl_kirim.split('T')[0],
            joDetail.no_jo,
          );
        }

        if (joDetail.id_io) {
          // NEW: check FG warehouse stock for this IO (edit mode)
          fetchGudangFGByIdIO(joDetail.id_io);

          const ioMountingData = await fetchIOMountingWithTahapan(
            joDetail.id_io,
          );
          if (ioMountingData.length > 0) {
            const joMountingMap = new Map();
            if (joDetail.jo_mounting?.length > 0) {
              joDetail.jo_mounting.forEach((jm: any) =>
                joMountingMap.set(jm.id_io_mounting, jm),
              );
            }

            const mergedMountings = ioMountingData.map((ioMounting: any) => {
              const existingJoMounting = joMountingMap.get(ioMounting.id);
              return {
                id: ioMounting.id,
                id_io: joDetail.id_io,
                spesifikasi: ioMounting.spesifikasi || '',
                nama_mounting: ioMounting.nama_mounting || '',
                barcode: ioMounting.barcode || '',
                format_data: ioMounting.format_data || '',
                ukuran_jadi_panjang: ioMounting.ukuran_jadi_panjang || 0,
                ukuran_jadi_lebar: ioMounting.ukuran_jadi_lebar || 0,
                ukuran_jadi_tinggi: ioMounting.ukuran_jadi_tinggi || 0,
                ukuran_jadi_terb_panjang:
                  ioMounting.ukuran_jadi_terb_panjang || 0,
                ukuran_jadi_terb_lebar: ioMounting.ukuran_jadi_terb_lebar || 0,
                jenis_kertas: ioMounting.jenis_kertas || '',
                gramature_kertas: ioMounting.gramature_kertas || 0,
                lebar_plano: ioMounting.lebar_plano || 0,
                panjang_plano: ioMounting.panjang_plano || 0,
                id_kertas: ioMounting.id_kertas || 0,
                nama_kertas: ioMounting.nama_kertas || '',
                jumlah_warna: ioMounting.jumlah_warna || 0,
                warna_depan: ioMounting.warna_depan || 0,
                warna_belakang: ioMounting.warna_belakang || 0,
                keterangan_warna_depan: ioMounting.keterangan_warna_depan || '',
                keterangan_warna_belakang:
                  ioMounting.keterangan_warna_belakang || '',
                id_coating_depan: ioMounting.id_coating_depan || 0,
                id_coating_belakang: ioMounting.id_coating_belakang || 0,
                nama_coating_depan: ioMounting.nama_coating_depan || '',
                nama_coating_belakang: ioMounting.nama_coating_belakang || '',
                merk_coating_depan: ioMounting.merk_coating_depan || '',
                merk_coating_belakang: ioMounting.merk_coating_belakang || '',
                id_jenis_pons: ioMounting.id_jenis_pons || 0,
                nama_jenis_pons: ioMounting.nama_jenis_pons || '',
                keterangan_jenis_pons: ioMounting.keterangan_jenis_pons || '',
                id_lem: ioMounting.id_lem || 0,
                nama_lem: ioMounting.nama_lem || '',
                keterangan_lem: ioMounting.keterangan_lem || '',
                merk_komp_lem: ioMounting.merk_komp_lem || '',
                merk_serat_kertas: ioMounting.merk_serat_kertas || '',
                id_layout: ioMounting.id_layout || '',
                lebar_layout: ioMounting.lebar_layout || 0,
                panjang_layout: ioMounting.panjang_layout || 0,
                ukuran_cetak_panjang_1: ioMounting.ukuran_cetak_panjang_1 || 0,
                ukuran_cetak_lebar_1: ioMounting.ukuran_cetak_lebar_1 || 0,
                ukuran_cetak_bagian_1: ioMounting.ukuran_cetak_bagian_1 || 0,
                ukuran_cetak_isi_1: ioMounting.ukuran_cetak_isi_1 || 0,
                ukuran_cetak_panjang_2: ioMounting.ukuran_cetak_panjang_2 || 0,
                ukuran_cetak_lebar_2: ioMounting.ukuran_cetak_lebar_2 || 0,
                ukuran_cetak_bagian_2: ioMounting.ukuran_cetak_bagian_2 || 0,
                ukuran_cetak_isi_2: ioMounting.ukuran_cetak_isi_2 || 0,
                isi_dalam_1_pack: ioMounting.isi_dalam_1_pack || 0,
                jenis_pack: ioMounting.jenis_pack || '',
                keterangan_pack: ioMounting.keterangan_pack || '',
                is_ukuran_partisi_sekat:
                  ioMounting.is_ukuran_partisi_sekat || false,
                lebar_partisi_1: ioMounting.lebar_partisi_1 || 0,
                panjang_partisi_1: ioMounting.panjang_partisi_1 || 0,
                lebar_partisi_2: ioMounting.lebar_partisi_2 || 0,
                panjang_partisi_2: ioMounting.panjang_partisi_2 || 0,
                tambahan_insheet_druk: ioMounting.tambahan_insheet_druk || 0,
                lampiran: ioMounting.lampiran || '',
                untuk: ioMounting.untuk || '',
                keterangan_revisi: ioMounting.keterangan_revisi || '',
                is_active: ioMounting.is_active ?? true,
                createdAt: ioMounting.createdAt || '',
                updatedAt: ioMounting.updatedAt || '',
                tahapan: ioMounting.tahapan || [],
                _joMountingRef: existingJoMounting || null,
              };
            });

            setMountingData(mergedMountings);

            const selectedJoMounting = joDetail.jo_mounting?.find(
              (jm: any) => jm.is_selected,
            );
            console.log('Selected JO mounting:', selectedJoMounting);
            if (selectedJoMounting) {
              setSelectedMounting(selectedJoMounting.id_io_mounting);
              // Rebuild insheetValues from stored jo_mounting data.
              // If jumlah_cetak_1/2 or tambahan_insheet_1/2 are present (dual
              // mode was used when this JO was created/edited), reconstruct
              // the split view; otherwise fall back to single-mode shape.
              const mountingRef = mergedMountings.find(
                (m: any) => m.id === selectedJoMounting.id_io_mounting,
              );
              const dual =
                mountingRef &&
                !!(
                  mountingRef.ukuran_cetak_bagian_2 &&
                  mountingRef.ukuran_cetak_isi_2
                ) &&
                (selectedJoMounting.jumlah_cetak_1 ||
                  selectedJoMounting.jumlah_cetak_2);

              if (dual) {
                // Only the aggregate distribution is stored, so rebuild the
                // per-side Cetak/Pond/Finishing from it (A + B == aggregate).
                const rebuilt = rebuildDualSplit(
                  {
                    cetak: selectedJoMounting.jumlah_insheet_cetak || 0,
                    pond: selectedJoMounting.jumlah_insheet_pond || 0,
                    finishing: selectedJoMounting.jumlah_insheet_finishing || 0,
                  },
                  {
                    bagian: mountingRef?.ukuran_cetak_bagian_1 || 1,
                    isi: mountingRef?.ukuran_cetak_isi_1 || 0,
                    jumlah_druk: selectedJoMounting.jumlah_cetak_1 || 0,
                    total_insheet: selectedJoMounting.tambahan_insheet_1 || 0,
                  },
                  {
                    bagian: mountingRef?.ukuran_cetak_bagian_2 || 0,
                    isi: mountingRef?.ukuran_cetak_isi_2 || 0,
                    jumlah_druk: selectedJoMounting.jumlah_cetak_2 || 0,
                    total_insheet: selectedJoMounting.tambahan_insheet_2 || 0,
                  },
                );

                setInsheetValues({
                  jumlah_druk:
                    (selectedJoMounting.jumlah_cetak_1 || 0) +
                    (selectedJoMounting.jumlah_cetak_2 || 0),
                  jumlah_insheet_cetak:
                    selectedJoMounting.jumlah_insheet_cetak || 0,
                  jumlah_insheet_pond:
                    selectedJoMounting.jumlah_insheet_pond || 0,
                  jumlah_insheet_finishing:
                    selectedJoMounting.jumlah_insheet_finishing || 0,
                  total_insheet: selectedJoMounting.total_insheet || 0,
                  jumlah_lp: selectedJoMounting.jumlah_kertas || 0,
                  formula_mode: 'dual',
                  qty_lp_raw:
                    (selectedJoMounting.jumlah_kertas || 0) -
                    Math.round(
                      (selectedJoMounting.tambahan_insheet_1 || 0) /
                        (mountingRef?.ukuran_cetak_bagian_1 || 1),
                    ),
                  split: rebuilt,
                });
              } else {
                setInsheetValues({
                  jumlah_druk:
                    selectedJoMounting.jumlah_druk_cetak -
                      selectedJoMounting.total_insheet || 0,
                  jumlah_insheet_cetak:
                    selectedJoMounting.jumlah_insheet_cetak || 0,
                  jumlah_insheet_pond:
                    selectedJoMounting.jumlah_insheet_pond || 0,
                  jumlah_insheet_finishing:
                    selectedJoMounting.jumlah_insheet_finishing || 0,
                  total_insheet: selectedJoMounting.total_insheet || 0,
                  jumlah_lp: selectedJoMounting.jumlah_kertas || 0,
                  formula_mode: 'single',
                  qty_lp_raw:
                    selectedJoMounting.jumlah_druk_cetak -
                      selectedJoMounting.total_insheet || 0,
                });
              }
            }
          }
        }

        if (joDetail.id_customer) {
          await fetchCustomerData(joDetail.id_customer);
        }

        setTimeout(() => setIsInitialEditLoad(false), 100);
      }
    } catch (error) {
      console.error('Error fetching JO detail:', error);
      alert('Gagal mengambil data JO');
      setIsInitialEditLoad(false);
    } finally {
      setLoading(false);
    }
  };

  // ── Reset form ────────────────────────────────────────────────────────────
  const resetForm = () => {
    setFormData({ ...initialFormData, tipe_jo: tipeJO });
    setSelectedMounting(null);
    setMountingData([]);
    setInsheetValues(emptyInsheetValues());
    setHasUnsavedChanges(false);
    setIsInitialEditLoad(false);
    setOriginalQty(0);
    setHasQtyBeenEdited(false);
    setCreateBlockReasons([]);
    setGudangFGStock(null);
    // NEW
    setFrekuensiInfo(null);
    setShowNextJOModal(false);
  };

  useEffect(() => {
    if (isOpen && editMode && editJOId) {
      fetchJODetail(editJOId);
    } else if (isOpen && !editMode) {
      resetForm();
    }
  }, [isOpen, editMode, editJOId]);

  // ── SO change handler ─────────────────────────────────────────────────────
  const handleSOChange = (soId: number) => {
    const selectedSO = soData.find((so) => so.id === soId);
    if (selectedSO) {
      // Compute block reasons from SO → io.io_mounting[].tahapan[]
      setCreateBlockReasons([]);

      const tglKirim = selectedSO.tgl_pengiriman
        ? selectedSO.tgl_pengiriman.split('T')[0]
        : new Date().toISOString().split('T')[0];

      setFormData((prev) => ({
        ...prev,
        id_so: selectedSO.id,
        id_io: selectedSO.id_io,
        id_customer: selectedSO.id_customer,
        id_produk: 0,
        no_so: selectedSO.no_so,
        no_io: selectedSO.no_io,
        customer: selectedSO.customer,
        produk: selectedSO.produk,
        po_qty: selectedSO.po_qty,
        no_po_customer: selectedSO.no_po_customer,
        alamat_pengiriman: selectedSO.alamat_pengiriman || '',
        standar_warna: selectedSO.ada_standar_warna || '',
        status_produk: selectedSO.status_produk || '',
        status_jo: selectedSO.status_jo || '-',
        tgl_kirim: tglKirim,
        next_jo: '',
      }));

      if (!editMode) fetchMountingData(selectedSO.id_io);
      fetchCustomerData(selectedSO.id_customer);
      // NEW: check FG warehouse stock for this IO
      fetchGudangFGByIdIO(selectedSO.id_io);
      // NEW: info frekuensi
      if (!editMode) fetchFrekuensi({ id_io: selectedSO.id_io });
      // NEW: Next JO otomatis (teks) — no_jo sendiri dibuang dari daftar
      fetchNextJO(selectedSO.id_io, tglKirim, formData.no_jo);
    } else {
      // Deselected
      setCreateBlockReasons([]);
      setFrekuensiInfo(null);
    }
  };

  // NEW: IO change handler (for IO proof mode)
  const handleIOChange = (ioId: number) => {
    const selectedIO = ioProofData.find((io) => io.id === ioId);
    if (selectedIO) {
      // Compute block reasons from IO → io_mounting[].tahapan[]
      setCreateBlockReasons([]);

      const tglKirim = selectedIO.tgl_pengiriman
        ? selectedIO.tgl_pengiriman.split('T')[0]
        : new Date().toISOString().split('T')[0];

      setFormData((prev) => ({
        ...prev,
        id_so: 0,
        no_so: '',
        id_io: selectedIO.id,
        id_customer: selectedIO.id_customer,
        id_produk: selectedIO.id_produk || 0,
        no_io: selectedIO.no_io,
        customer: selectedIO.customer,
        produk: selectedIO.produk,
        po_qty: 0,
        no_po_customer: '',
        alamat_pengiriman: selectedIO.alamat_pengiriman || '',
        standar_warna: selectedIO.ada_standar_warna || '',
        status_produk: selectedIO.status_produk || '',
        status_jo: '-',
        tgl_kirim: tglKirim,
        // NEW
        next_jo: '',
      }));

      fetchMountingData(selectedIO.id);
      fetchCustomerData(selectedIO.id_customer);
      // NEW: check FG warehouse stock for this IO
      fetchGudangFGByIdIO(selectedIO.id);
      // NEW: info frekuensi
      fetchFrekuensi({ id_io: selectedIO.id });
      // NEW: Next JO otomatis (teks) — no_jo sendiri dibuang dari daftar
      fetchNextJO(selectedIO.id, tglKirim, formData.no_jo);
    } else {
      setCreateBlockReasons([]);
      setFrekuensiInfo(null);
    }
  };

  const handleFieldChange = (field: string, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleMountingSelect = (mountingId: number) => {
    if (selectedMounting === mountingId) {
      setSelectedMounting(null);
      setCreateBlockReasons([]); // clear when deselecting
      setFormData((prev) => ({
        ...prev,
        spesifikasi: '',
        qty_druk: 0,
        qty_lp: 0,
      }));
      setInsheetValues(emptyInsheetValues());
    } else {
      setSelectedMounting(mountingId);
      const mounting = mountingData.find((m) => m.id === mountingId);
      if (mounting) {
        // Compute block reasons from this mounting's tahapan only
        const tahapan: TahapanItem[] = (mounting as any).tahapan ?? [];
        setCreateBlockReasons(
          getCreateBlockReasons(tahapan, mounting.spesifikasi),
        );

        setFormData((prev) => ({
          ...prev,
          spesifikasi: mounting.spesifikasi || '',
        }));
        if (!editMode && formData.qty) {
          calculateInsheetFromQty(formData.qty, mounting);
        }
      }
    }
  };

  // ── handleTotalInsheetChange (delegates to shared util; single or dual) ───
  // NOTE: changing the total re-applies the automatic distribution
  // (Cetak/Pond/Finishing), because the old manual split no longer adds up.
  const handleTotalInsheetChange = (totalValue: number) => {
    if (!selectedMounting) return;
    setIsManualInsheetEdit(true);

    const mounting = mountingData.find((m) => m.id === selectedMounting);
    if (!mounting) return;

    const result = applyManualTotalInsheet(
      totalValue,
      mounting,
      insheetValues,
      prosesInsheetData,
    );
    const newQty = deriveQtyFromInsheet(mounting, result);

    setFormData((prev) => ({
      ...prev,
      qty: newQty,
      qty_druk: result.jumlah_druk,
      qty_lp: result.jumlah_lp,
    }));
    setInsheetValues(result);

    if (editMode) setHasQtyBeenEdited(true);
  };

  // ── NEW: manual distribution (Cetak / Pond / Finishing) ───────────────────
  const handleDistributionChange = (
    key: DistributionKey,
    value: number,
    side?: DistributionSide,
  ) => {
    setHasUnsavedChanges(true);
    setInsheetValues((prev) =>
      side
        ? setSideDistribution(prev, side, key, value)
        : setSingleDistribution(prev, key, value),
    );
  };

  const handleResetDistribution = () => {
    setInsheetValues((prev) => resetDistribution(prev, prosesInsheetData));
  };

  const handleQtyChange = (newQty: number) => {
    if (editMode && newQty !== originalQty) setHasQtyBeenEdited(true);
    setFormData((prev) => ({ ...prev, qty: newQty }));

    if (!selectedMounting) return;
    const mounting = mountingData.find((m) => m.id === selectedMounting);
    if (mounting && (!editMode || hasQtyBeenEdited || newQty !== originalQty)) {
      calculateInsheetFromQty(newQty, mounting);
    }
  };

  // ── Distribution validation (create + edit) ───────────────────────────────
  const distributionErrors: string[] = selectedMounting
    ? getDistributionErrors(insheetValues)
    : [];

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    const isIOBased =
      isIOProofMode || (editMode && !formData.id_so && !!formData.id_io);

    if (isIOBased) {
      if (!formData.id_io) {
        alert('Pilih IO terlebih dahulu');
        return;
      }
    } else {
      if (!formData.id_so) {
        alert('Pilih SO terlebih dahulu');
        return;
      }
    }

    if (!selectedMounting) {
      alert('Pilih mounting terlebih dahulu');
      return;
    }

    // Guard against blocked submission
    if (!editMode && createBlockReasons.length > 0) {
      alert(
        'JO tidak dapat dibuat:\n' +
          createBlockReasons.map((r) => `• ${r}`).join('\n'),
      );
      return;
    }

    // Guard: distribution Cetak + Pond + Finishing must equal total insheet
    if (distributionErrors.length > 0) {
      alert(
        'Distribusi insheet belum sesuai, perbaiki terlebih dahulu:\n' +
          distributionErrors.map((r) => `• ${r}`).join('\n'),
      );
      return;
    }

    const displayedJumlahDruk = insheetValues.jumlah_druk;

    const joMountingData = mountingData.map(
      (mounting: ExtendedMountingData) => {
        const isSelected = mounting.id === selectedMounting;
        const joMountingRef = mounting._joMountingRef;

        if (isSelected) {
          return {
            id: joMountingRef?.id || null,
            id_jo: formData.id_jo,
            id_io_mounting: mounting.id,
            id_kertas: mounting.id_kertas,
            nama_kertas: mounting.nama_kertas,
            nama_mounting: mounting.nama_mounting,
            gramature_kertas: mounting.gramature_kertas,
            panjang_kertas: mounting.panjang_plano,
            lebar_kertas: mounting.lebar_plano,
            jumlah_kertas: insheetValues.jumlah_lp,
            ukuran_cetak_panjang_1: mounting.ukuran_cetak_panjang_1,
            ukuran_cetak_lebar_1: mounting.ukuran_cetak_lebar_1,
            ukuran_cetak_bagian_1: mounting.ukuran_cetak_bagian_1,
            ukuran_cetak_isi_1: mounting.ukuran_cetak_isi_1,
            // ── per-side druk/insheet (populated when formula_mode === 'dual') ──
            jumlah_cetak_1: insheetValues.split?.a.jumlah_druk ?? 0,
            tambahan_insheet_1: insheetValues.split?.a.total_insheet ?? 0,
            ukuran_cetak_panjang_2: mounting.ukuran_cetak_panjang_2 || 0,
            ukuran_cetak_lebar_2: mounting.ukuran_cetak_lebar_2 || 0,
            ukuran_cetak_bagian_2: mounting.ukuran_cetak_bagian_2 || 0,
            ukuran_cetak_isi_2: mounting.ukuran_cetak_isi_2 || 0,
            jumlah_cetak_2: insheetValues.split?.b.jumlah_druk ?? 0,
            tambahan_insheet_2: insheetValues.split?.b.total_insheet ?? 0,
            jumlah_druk_cetak: displayedJumlahDruk,
            jumlah_insheet_cetak: insheetValues.jumlah_insheet_cetak,
            jumlah_druk_pond: displayedJumlahDruk,
            jumlah_insheet_pond: insheetValues.jumlah_insheet_pond,
            jumlah_druk_finishing: displayedJumlahDruk,
            jumlah_insheet_finishing: insheetValues.jumlah_insheet_finishing,
            total_insheet: insheetValues.total_insheet,
            is_selected: true,
          };
        } else {
          return {
            id: joMountingRef?.id || null,
            id_jo: formData.id_jo,
            id_io_mounting: mounting.id,
            nama_mounting: mounting.nama_mounting,
            id_kertas: mounting.id_kertas,
            nama_kertas: mounting.nama_kertas,
            gramature_kertas: mounting.gramature_kertas,
            panjang_kertas: mounting.panjang_plano,
            lebar_kertas: mounting.lebar_plano,
            jumlah_kertas: 0,
            ukuran_cetak_panjang_1: mounting.ukuran_cetak_panjang_1,
            ukuran_cetak_lebar_1: mounting.ukuran_cetak_lebar_1,
            ukuran_cetak_bagian_1: mounting.ukuran_cetak_bagian_1,
            ukuran_cetak_isi_1: mounting.ukuran_cetak_isi_1,
            jumlah_cetak_1: 0,
            tambahan_insheet_1: 0,
            ukuran_cetak_panjang_2: mounting.ukuran_cetak_panjang_2 || 0,
            ukuran_cetak_lebar_2: mounting.ukuran_cetak_lebar_2 || 0,
            ukuran_cetak_bagian_2: mounting.ukuran_cetak_bagian_2 || 0,
            ukuran_cetak_isi_2: mounting.ukuran_cetak_isi_2 || 0,
            jumlah_cetak_2: 0,
            tambahan_insheet_2: 0,
            jumlah_druk_cetak: 0,
            jumlah_insheet_cetak: 0,
            jumlah_druk_pond: 0,
            jumlah_insheet_pond: 0,
            jumlah_druk_finishing: 0,
            jumlah_insheet_finishing: 0,
            total_insheet: 0,
            is_selected: false,
          };
        }
      },
    );

    try {
      setLoading(true);
      // disimpan/diupdate, dibuang dari daftar.
      let nextJOText = formData.next_jo || '';
      if (formData.id_io && formData.tgl_kirim) {
        const fetched = await fetchNextJOText(
          formData.id_io,
          formData.tgl_kirim,
          formData.no_jo,
        );
        if (fetched !== null) nextJOText = fetched;
      }
      nextJOText = sanitizeNextJO(nextJOText, formData.no_jo);

      const submitData = {
        ...formData,
        frekuensi: formData.frekuensi ?? 1,
        next_jo: nextJOText || '-', // ← kosong dikirim sebagai '-'
        jo_mounting: joMountingData,
      };

      if (editMode && editJOId) {
        const url = `${import.meta.env.VITE_API_LINK}/ppic/jo/${editJOId}`;
        const res: AxiosResponse = await axios.put(url, submitData, {
          withCredentials: true,
        });
        if (res.data.success || res.data.succes) {
          console.log('JO updated successfully:', submitData);
          alert('JO berhasil diupdate');
          setHasUnsavedChanges(false);
          onSuccess();
          onClose();
        }
      } else {
        const url = `${import.meta.env.VITE_API_LINK}/ppic/jo`;
        const res: AxiosResponse = await axios.post(url, submitData, {
          withCredentials: true,
        });
        if (res.data.success || res.data.succes) {
          alert('JO berhasil dibuat');
          setHasUnsavedChanges(false);
          onSuccess();
          onClose();
        }
      }
    } catch (error: any) {
      console.error('Error saving JO:', error);
      alert(error.response?.data?.msg || 'Gagal menyimpan JO');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const handleClose = () => {
    if (hasUnsavedChanges) {
      const confirmClose = window.confirm(
        'Anda memiliki perubahan yang belum disimpan. Apakah Anda yakin ingin menutup form ini?',
      );
      if (confirmClose) {
        resetForm();
        onClose();
      }
    } else {
      resetForm();
      onClose();
    }
  };

  const selectedMountingData = selectedMounting
    ? mountingData.find((m) => m.id === selectedMounting)
    : null;

  // Block reasons: tahapan/spesifikasi (create only) + distribution (create & edit)
  const hasDistributionError = distributionErrors.length > 0;
  const allBlockReasons: string[] = [
    ...(!editMode ? createBlockReasons : []),
    ...distributionErrors,
  ];
  const isSubmitBlocked = allBlockReasons.length > 0;

  return ReactDOM.createPortal(
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="flex items-center justify-center w-full h-full px-4 py-4">
        <div
          className="fixed inset-0 transition-opacity bg-gray-500 bg-opacity-75"
          onClick={handleClose}
        />
        <div className="relative w-full h-full max-w-[95vw] max-h-[95vh] overflow-hidden text-left align-middle transition-all transform bg-white shadow-xl rounded-lg flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b bg-gradient-to-r from-blue-600 to-blue-700 flex-shrink-0">
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-white">
                  {editMode ? `Edit ${tipeJO}` : `Tambah ${tipeJO}`}
                </h2>
                {isIOProofMode && (
                  <span className="px-2 py-0.5 text-xs font-semibold bg-teal-400 text-white rounded-full">
                    Dari IO
                  </span>
                )}
                {tipeJO === 'JO PROOF' && !isIOProofMode && !editMode && (
                  <span className="px-2 py-0.5 text-xs font-semibold bg-blue-400 text-white rounded-full">
                    Dari SO
                  </span>
                )}
              </div>
              {formData.status_produk && (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-xs text-white opacity-90">
                    Status Produk:
                  </span>
                  <span
                    className={`px-3 py-1 text-xs font-semibold rounded-full ${
                      formData.status_produk?.toLowerCase() === 'acc'
                        ? 'bg-green-500 text-white'
                        : 'bg-yellow-400 text-gray-800'
                    }`}
                  >
                    {formData.status_produk}
                  </span>
                  {formData.status_produk?.toLowerCase() !== 'acc' && (
                    <span className="text-xs text-yellow-200">
                      ⚠ Product not yet accepted
                    </span>
                  )}
                </div>
              )}
            </div>
            <button
              onClick={handleClose}
              className="text-white hover:text-gray-200 transition-colors"
            >
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>

          {/* ── NEW: Info Frekuensi + Next JO (di atas, setelah SO/IO dipilih) ── */}
          {!!formData.id_io && (
            <div className="flex-shrink-0 mx-6 mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 bg-indigo-50 border border-indigo-200 rounded-lg px-4 py-3">
              <div className="flex items-center gap-2 text-sm">
                <span className="text-gray-600">Jumlah JO:</span>
                {loadingFrekuensi ? (
                  <span className="text-xs text-gray-400">memuat...</span>
                ) : (
                  <span className="px-2.5 py-0.5 text-sm font-bold text-indigo-700 bg-white border border-indigo-200 rounded-full">
                    {frekuensiInfo ? frekuensiInfo.jumlah_jo : '-'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-sm">
                <span className="text-gray-600">Frekuensi:</span>
                {loadingFrekuensi ? (
                  <span className="text-xs text-gray-400">memuat...</span>
                ) : (
                  <span className="px-2.5 py-0.5 text-sm font-bold text-indigo-700 bg-white border border-indigo-200 rounded-full">
                    {formData.frekuensi ?? '-'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-sm flex-1 min-w-[260px]">
                <span className="text-gray-600 whitespace-nowrap">
                  Next JO:
                </span>
                <input
                  type="text"
                  value={formData.next_jo || ''}
                  onChange={(e) => handleFieldChange('next_jo', e.target.value)}
                  placeholder="-"
                  className="flex-1 px-2 py-1 text-sm border border-indigo-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-purple-400"
                />
                <button
                  type="button"
                  onClick={() => setShowNextJOModal(true)}
                  disabled={!formData.id_io || !formData.tgl_kirim}
                  className="px-3 py-1 text-xs font-semibold text-white bg-purple-500 hover:bg-purple-600 disabled:bg-gray-400 disabled:cursor-not-allowed rounded-full transition-colors whitespace-nowrap"
                >
                  Lihat Next JO
                </button>
              </div>

              <div className="ml-auto text-xs text-gray-500">
                Tgl Kirim: {formatTanggalID(formData.tgl_kirim)}
              </div>
            </div>
          )}

          {/* ── Block reasons banner (create mode only, after SO/IO is selected) ── */}
          {!editMode && createBlockReasons.length > 0 && (
            <div className="flex-shrink-0 mx-6 mt-4 flex items-start gap-3 bg-red-50 border border-red-300 rounded-lg px-4 py-3">
              <svg
                className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
                />
              </svg>
              <div>
                <p className="text-sm font-semibold text-red-700">
                  JO tidak dapat dibuat — selesaikan item berikut terlebih
                  dahulu:
                </p>
                <ul className="mt-1 list-disc list-inside space-y-0.5">
                  {createBlockReasons.map((reason, i) => (
                    <li key={i} className="text-xs text-red-600">
                      {reason}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* ── Distribution banner (create + edit) ── */}
          {hasDistributionError && (
            <div className="flex-shrink-0 mx-6 mt-4 flex items-start gap-3 bg-amber-50 border border-amber-400 rounded-lg px-4 py-3">
              <svg
                className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
                />
              </svg>
              <div>
                <p className="text-sm font-semibold text-amber-800">
                  Distribusi insheet belum sesuai — data tidak bisa{' '}
                  {editMode ? 'diupdate' : 'disimpan'} sebelum diperbaiki:
                </p>
                <ul className="mt-1 list-disc list-inside space-y-0.5">
                  {distributionErrors.map((err, i) => (
                    <li key={i} className="text-xs text-amber-700">
                      {err}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Body — Two Column Layout */}
          <div className="flex-1 overflow-hidden flex mt-4">
            {/* LEFT */}
            <div className="w-1/3 border-r overflow-y-auto p-6 bg-gray-50">
              <div className="space-y-6">
                <BasicInfoSection
                  formData={formData}
                  soData={soData}
                  ioProofData={ioProofData}
                  onSOChange={handleSOChange}
                  onIOChange={handleIOChange}
                  loadingMounting={loadingMounting}
                  editMode={editMode}
                  isIOProofMode={isIOProofMode}
                />
                <ProductionDetailsSection
                  formData={formData}
                  onChange={handleFieldChange}
                  onQtyChange={handleQtyChange}
                  gudangFGStock={gudangFGStock}
                  loadingGudangFG={loadingGudangFG}
                  onApplyGudangFGStock={applyGudangFGStock}
                />
              </div>
            </div>

            {/* RIGHT */}
            <div className="w-2/3 overflow-y-auto p-6">
              <div className="space-y-6">
                <MountingSection
                  mountingData={mountingData}
                  selectedMounting={selectedMounting}
                  onMountingSelect={handleMountingSelect}
                  loadingMounting={loadingMounting}
                  insheetValues={insheetValues}
                />
                {selectedMountingData && (
                  <InsheetCalculationSection
                    mounting={selectedMountingData}
                    qty={formData.qty || 0}
                    insheetValues={insheetValues}
                    onTotalInsheetChange={handleTotalInsheetChange}
                    onDistributionChange={handleDistributionChange}
                    onResetDistribution={handleResetDistribution}
                    distributionEditable
                  />
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t bg-gray-50 flex-shrink-0">
            <button
              onClick={handleClose}
              className="px-5 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
              disabled={loading}
            >
              Batal
            </button>

            {/* Submit button — with tooltip when blocked */}
            <div className="relative group">
              <button
                onClick={handleSubmit}
                disabled={loading || !selectedMounting || isSubmitBlocked}
                className={`px-5 py-2 text-sm font-medium text-white border border-transparent rounded-md flex items-center gap-2 transition-colors ${
                  isSubmitBlocked
                    ? 'bg-red-400 cursor-not-allowed opacity-70'
                    : 'bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed'
                }`}
              >
                {loading && (
                  <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                )}
                {isSubmitBlocked && (
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"
                    />
                  </svg>
                )}
                {loading
                  ? 'Menyimpan...'
                  : hasDistributionError
                  ? 'Distribusi Insheet Belum Sesuai'
                  : isSubmitBlocked
                  ? 'Tidak Dapat Dibuat'
                  : editMode
                  ? 'Update JO'
                  : 'Simpan JO'}
              </button>

              {/* Hover tooltip showing block reasons */}
              {isSubmitBlocked && (
                <div className="absolute z-20 bottom-full right-0 mb-2 w-72 bg-white text-black text-xs border border-red-300 rounded-lg shadow-lg p-3 hidden group-hover:block pointer-events-none">
                  <p className="font-semibold mb-1.5 text-red-600">
                    {editMode
                      ? 'Tidak bisa mengupdate JO:'
                      : 'Tidak bisa membuat JO:'}
                  </p>
                  <ul className="list-disc list-inside space-y-1">
                    {allBlockReasons.map((reason, i) => (
                      <li key={i} className="text-gray-700">
                        {reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* NEW: Modal Next JO */}
      <JONextModal
        isOpen={showNextJOModal}
        onClose={() => setShowNextJOModal(false)}
        idIO={formData.id_io || 0}
        tglKirim={formData.tgl_kirim || ''}
      />
    </div>,
    document.body,
  );
};

export default JOPPICCreateModal;
