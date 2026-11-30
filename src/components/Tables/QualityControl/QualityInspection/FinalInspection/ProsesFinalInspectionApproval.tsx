import React from 'react';
import FinalInspectionList from './FinalInspectionList';

// Tab Approval: tiket yang menunggu approval atasan.
// Tombol Approve/Reject hanya muncul untuk role atasan.
function ProsesFinalInspectionApproval() {
  return <FinalInspectionList bagian="approval" />;
}

export default ProsesFinalInspectionApproval;
