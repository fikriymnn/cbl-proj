import React from 'react';
import { PayrollPeriodeList } from './PengajuanPayrollMinggu';

/**
 * History payroll mingguan.
 * Memakai tampilan yang sama dengan Pengajuan Payroll Mingguan, tapi
 * read-only: hanya lihat detail, print slip, dan export Excel.
 */
function HistoryMinggu() {
  return <PayrollPeriodeList mode="history" />;
}

export default HistoryMinggu;
