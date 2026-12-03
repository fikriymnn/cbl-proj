import { PayrollBulananList } from './PengajuanPayrollBulan';

// Tampilan sama dengan Pengajuan Payroll Bulanan, tapi read-only.
function HistoryBulan() {
  return <PayrollBulananList mode="history" />;
}

export default HistoryBulan;
