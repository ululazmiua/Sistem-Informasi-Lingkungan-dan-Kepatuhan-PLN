import { apiFetch } from './http';

export function getSubmissionsApi(params = {}) {
  const qs = new URLSearchParams();
  if (params.unitId) qs.set('unitId', params.unitId);
  if (params.status) qs.set('status', params.status);
  if (params.scope) qs.set('scope', params.scope);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/submissions${query}`);
}

export function getSubmissionByIdApi(id) {
  return apiFetch(`/submissions/${id}`);
}

export function createSubmissionApi(taskId, values, files, unitId) {
  const fd = new FormData();
  fd.append('taskId', taskId);
  if (unitId) fd.append('unitId', unitId);
  fd.append('values', JSON.stringify(values));
  Object.entries(files || {}).forEach(([fieldId, file]) => {
    if (file) {
      fd.append(`file_${fieldId}`, file);
    }
  });
  return apiFetch('/submissions', {
    method: 'POST',
    body: fd,
  });
}

export function resubmitSubmissionApi(id, values, files) {
  const fd = new FormData();
  fd.append('values', JSON.stringify(values));
  Object.entries(files || {}).forEach(([fieldId, file]) => {
    if (file) {
      fd.append(`file_${fieldId}`, file);
    }
  });
  return apiFetch(`/submissions/${id}/resubmit`, {
    method: 'PUT',
    body: fd,
  });
}

export function verifySubmissionApi(id, decision, note) {
  return apiFetch(`/submissions/${id}/verify`, {
    method: 'PATCH',
    body: JSON.stringify({ decision, note }),
  });
}
