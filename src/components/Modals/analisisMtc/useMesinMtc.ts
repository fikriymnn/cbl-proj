import { useEffect, useState } from 'react';
import axios from 'axios';
import { MesinMtc, norm } from './sparepartTypes';

const API = import.meta.env.VITE_API_LINK;

export type SumberDefault = 'pemetaan' | 'nama' | null;

/**
 * Daftar mesin maintenance + mesin default untuk tiket.
 *
 * Nama mesin di tiket adalah mesin produksi. Mesin maintenance-nya dicari:
 * 1. dari pemetaan master mesin tahapan (`id_mesin_mtc`);
 * 2. kalau belum dipetakan, dari nama mesin maintenance yang sama persis.
 */
export function useMesinMtc(namaMesinTiket: string | undefined) {
  const [mesinList, setMesinList] = useState<MesinMtc[]>([]);
  const [defaultIdMesin, setDefaultIdMesin] = useState<number | null>(null);
  const [sumber, setSumber] = useState<SumberDefault>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [mesinRes, tahapanRes] = await Promise.all([
          axios.get(`${API}/master/mesin`, { withCredentials: true }),
          axios
            .get(`${API}/master/mesinTahapan`, { withCredentials: true })
            .catch(() => null), // pemetaan opsional
        ]);
        if (cancelled) return;

        const list: MesinMtc[] = Array.isArray(mesinRes.data)
          ? mesinRes.data
          : mesinRes.data?.data ?? [];
        setMesinList(list);

        const target = norm(namaMesinTiket);
        if (!target) return;

        const tahapanList: any[] = Array.isArray(tahapanRes?.data)
          ? tahapanRes!.data
          : tahapanRes?.data?.data ?? [];
        const tahapan = tahapanList.find(
          (t) => norm(t.nama_mesin) === target || norm(t.kode_mesin) === target,
        );
        if (tahapan?.id_mesin_mtc) {
          setDefaultIdMesin(Number(tahapan.id_mesin_mtc));
          setSumber('pemetaan');
          return;
        }

        const byName = list.find((m) => norm(m.nama_mesin) === target);
        if (byName) {
          setDefaultIdMesin(byName.id);
          setSumber('nama');
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [namaMesinTiket]);

  return { mesinList, defaultIdMesin, sumber, isLoading };
}
