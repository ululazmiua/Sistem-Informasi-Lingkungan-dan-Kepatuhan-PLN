import { apiFetch } from './http';

export function getComplianceMatrixApi(category, year) {
  const qs = new URLSearchParams({ category, year: String(year) });
  return apiFetch(`/compliance/matrix?${qs.toString()}`);
}

export function upsertComplianceScheduleApi(data) {
  return apiFetch('/compliance/schedule', {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export function uploadComplianceReportApi({ category, unitId, year, periodKey, notes, file }) {
  const fd = new FormData();
  fd.append('category', category);
  fd.append('unitId', unitId);
  fd.append('year', String(year));
  fd.append('periodKey', periodKey);
  fd.append('notes', notes || '');
  fd.append('file', file);
  return apiFetch('/compliance/upload', {
    method: 'POST',
    body: fd,
  });
}

export function verifyComplianceReportApi(id, decision, note) {
  return apiFetch(`/compliance/reports/${id}/verify`, {
    method: 'PATCH',
    body: JSON.stringify({ decision, note }),
  });
}

export function getNeracaApi(unitId, year, month) {
  const qs = new URLSearchParams({ unitId, year: String(year), month: String(month) });
  return apiFetch(`/neraca?${qs.toString()}`);
}

export function saveNeracaApi({ unitId, year, month, status, items, attachment }) {
  const fd = new FormData();
  fd.append('unitId', unitId);
  fd.append('year', String(year));
  fd.append('month', String(month));
  fd.append('status', status);
  fd.append('items', JSON.stringify(items));
  if (attachment) {
    fd.append('attachment', attachment);
  }
  return apiFetch('/neraca', {
    method: 'POST',
    body: fd,
  });
}

export function verifyNeracaApi(id, decision, note) {
  return apiFetch(`/neraca/${id}/verify`, {
    method: 'PATCH',
    body: JSON.stringify({ decision, note }),
  });
}

export function getTPSChecklistApi(unitId, year, semester) {
  const qs = new URLSearchParams({ unitId, year: String(year), semester: String(semester) });
  return apiFetch(`/tps-checklist?${qs.toString()}`);
}

export function saveTPSChecklistApi({
  unitId,
  year,
  semester,
  sector,
  location,
  assessorTeam,
  assessmentDate,
  status,
  items,
  photos,
}) {
  const fd = new FormData();
  fd.append('unitId', unitId);
  fd.append('year', String(year));
  fd.append('semester', String(semester));
  fd.append('sector', sector || '');
  fd.append('location', location || '');
  fd.append('assessorTeam', assessorTeam || '');
  fd.append('assessmentDate', assessmentDate || '');
  fd.append('status', status || 'MENUNGGU');
  fd.append('items', JSON.stringify(items));
  Object.entries(photos || {}).forEach(([no, file]) => {
    if (file) fd.append(`photo_${no}`, file);
  });
  return apiFetch('/tps-checklist', {
    method: 'POST',
    body: fd,
  });
}

export function verifyTPSChecklistApi(id, decision, note, items) {
  return apiFetch(`/tps-checklist/${id}/verify`, {
    method: 'PATCH',
    body: JSON.stringify({
      decision,
      note,
      items: items.map(({ no, answer, keterangan }) => ({ no, answer, keterangan })),
    }),
  });
}

export function getReportAssignmentApi(category) {
  return apiFetch(`/compliance/assignments/${category}`);
}

export function updateUnitDocumentsApi(category, unitId, documents) {
  return apiFetch(`/compliance/documents/${category}/${unitId}`, {
    method: 'PUT',
    body: JSON.stringify({ documents }),
  });
}

export function updateReportAssignmentApi(category, targetUnits) {
  return apiFetch(`/compliance/assignments/${category}`, {
    method: 'PUT',
    body: JSON.stringify({ targetUnits }),
  });
}
