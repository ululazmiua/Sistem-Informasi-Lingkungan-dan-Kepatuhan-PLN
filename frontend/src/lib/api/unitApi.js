import { apiFetch } from './http';

export function getUnitsApi() {
  return apiFetch('/units');
}

export function createUnitApi(data) {
  return apiFetch('/units', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function updateUnitApi(id, data) {
  return apiFetch(`/units/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export function deleteUnitApi(id) {
  return apiFetch(`/units/${id}`, {
    method: 'DELETE',
  });
}
