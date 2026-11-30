import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import Pagination from '@mui/material/Pagination';
import Stack from '@mui/material/Stack';
import convertTimeStampToDate from '../../../../../utils/converDateTime';
import {
  ApprovalBadge,
  FINAL_URL,
  FinalApprovalActions,
  RevisiReason,
  canApproveFinal,
  isRevisi,
  useMe,
} from './finalInspectionApproval';

interface Props {
  bagian: 'incoming' | 'approval' | 'history';
  /**
   * Tombol Approve/Reject di tab approval:
   * 'auto' = hanya untuk role atasan, 'always' = selalu (menu khusus atasan).
   */
  actions?: 'auto' | 'always' | 'never';
}

const LIMIT = 15;

function FinalInspectionList({ bagian, actions = 'auto' }: Props) {
  const me = useMe();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [filterRevisi, setFilterRevisi] = useState('');
  const [list, setList] = useState<any>();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getData();
  }, [page, appliedSearch, filterRevisi]);

  async function getData() {
    setLoading(true);
    try {
      const res = await axios.get(FINAL_URL, {
        params: {
          bagian_tiket: bagian,
          search: appliedSearch || undefined,
          status_approval: filterRevisi || undefined,
          // page + limit supaya response membawa history (alasan revisi)
          page,
          limit: LIMIT,
        },
        withCredentials: true,
      });
      setList(res.data);
    } catch (error: any) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  }

  const showActions =
    bagian === 'approval' &&
    (actions === 'always' || (actions === 'auto' && canApproveFinal(me)));

  const rows: any[] = list?.data ?? [];

  return (
    <main className="overflow-x-scroll">
      <div className="min-w-[900px] bg-white rounded-xl">
        <div className="flex w-full justify-end h-full items-end gap-2 border-b-8 border-[#D8EAFF] px-4 py-2">
          {bagian === 'incoming' && (
            <div className="flex flex-col gap-1 w-[20%]">
              <p className="text-xs text-primary font-semibold">Tampilkan</p>
              <select
                value={filterRevisi}
                onChange={(e) => {
                  setFilterRevisi(e.target.value);
                  setPage(1);
                }}
                className="rounded-md h-8 bg-[#D8EAFF] px-2 w-full text-sm"
              >
                <option value="">Semua (baru + revisi)</option>
                <option value="rejected">Revisi: ditolak atasan</option>
                <option value="rejected fg">Revisi: ditolak FG</option>
              </select>
            </div>
          )}
          <div className="flex flex-col gap-1 w-[40%]">
            <p className="text-xs text-primary font-semibold">Cari</p>
            <input
              className="rounded-md h-8 bg-[#D8EAFF] px-2 w-full"
              placeholder="Nomor Jo, Io, Produk, Customer"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setPage(1);
                  setAppliedSearch(search);
                }
              }}
            />
          </div>
          <button
            onClick={() => {
              setPage(1);
              setAppliedSearch(search);
            }}
            className="bg-primary text-white rounded-md px-4 h-8"
          >
            Cari
          </button>
        </div>

        <div className="w-full h-full flex-col border-b-8 border-[#D8EAFF]">
          <div className="grid grid-cols-12 border-b-8 border-[#D8EAFF] py-4 gap-2 items-center">
            <div className="w-full h-full sticky left-0 z-20 gap-8 col-span-1 flex items-center">
              <div className="w-2 h-full sticky left-0 z-20" />
              <label className="text-neutral-500 text-sm font-semibold">NO</label>
            </div>
            <label className="text-neutral-500 text-sm font-semibold">No. JO</label>
            <label className="text-neutral-500 text-sm font-semibold col-span-2">
              Customer
            </label>
            <label className="text-neutral-500 text-sm font-semibold col-span-2">
              Nama Produk
            </label>
            <label className="text-neutral-500 text-sm font-semibold col-span-1">
              Inspector
            </label>
            <label className="text-neutral-500 text-sm font-semibold col-span-1">
              {bagian === 'incoming' ? 'Tanggal' : 'Hasil'}
            </label>
            <label className="text-neutral-500 text-sm font-semibold col-span-2">
              Status Approval
            </label>
            <div className="col-span-2" />
          </div>

          {loading && (
            <div className="py-8 text-center text-sm text-gray-400">Memuat…</div>
          )}
          {!loading && rows.length === 0 && (
            <div className="py-8 text-center text-sm text-gray-400">
              Tidak ada data
            </div>
          )}
          {!loading &&
            rows.map((data: any, i: number) => {
              const tglTicket = convertTimeStampToDate(data.createdAt);
              const revisi = isRevisi(data);
              return (
                <div
                  key={data.id ?? i}
                  className="grid grid-cols-12 border-b-8 border-[#D8EAFF] gap-2 items-center py-1"
                >
                  <div className="w-full h-full sticky left-0 z-20 gap-8 col-span-1 flex items-center">
                    <div
                      className={`w-2 h-full sticky left-0 z-20 ${
                        revisi
                          ? 'bg-red-500'
                          : bagian === 'approval'
                          ? 'bg-amber-500'
                          : 'bg-green-600'
                      }`}
                    />
                    <label className="text-neutral-500 text-sm font-semibold">
                      {(page - 1) * LIMIT + i + 1}
                    </label>
                  </div>
                  <label className="text-neutral-500 text-sm font-semibold">
                    {data.no_jo}
                  </label>
                  <label className="text-neutral-500 text-sm font-semibold col-span-2">
                    {data.customer}
                  </label>
                  <label className="text-neutral-500 text-sm font-semibold col-span-2">
                    {data.nama_produk}
                  </label>
                  <label className="text-neutral-500 text-sm font-semibold col-span-1">
                    {data.data_inspector?.nama}
                  </label>
                  <label className="text-neutral-500 text-sm font-semibold col-span-1">
                    {bagian === 'incoming' ? tglTicket : data.status}
                  </label>
                  <div className="col-span-2">
                    <ApprovalBadge data={data} />
                    <RevisiReason data={data} compact />
                  </div>
                  <div className="justify-end flex items-center gap-2 pr-2 col-span-2">
                    {showActions && (
                      <FinalApprovalActions data={data} onDone={() => getData()} />
                    )}
                    <Link to={`/qc/inspection/final/check-awal/${data.id}`}>
                      <button className="uppercase px-3 inline-flex rounded-[3px] items-center text-white text-xs font-bold py-2 my-2 hover:bg-blue-400 border bg-blue-600 border-blue-600 justify-center">
                        {bagian === 'incoming' ? (revisi ? 'REVISI' : 'PILIH') : 'DETAIL'}
                      </button>
                    </Link>
                  </div>
                </div>
              );
            })}
        </div>
      </div>
      <div className="w-full flex justify-center mt-5">
        <Stack spacing={2}>
          <Pagination
            count={list?.total_page ?? 1}
            page={page}
            color="primary"
            onChange={(_, p) => setPage(p)}
          />
        </Stack>
      </div>
    </main>
  );
}

export default FinalInspectionList;
