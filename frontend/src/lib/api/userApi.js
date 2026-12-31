import { apiFetch } from './http';

export function getUsersApi() {
  return apiFetch('/users');
}

export function createUserApi(data) {
  return apiFetch('/users', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function updateUserApi(id, data) {
  return apiFetch(`/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export function deleteUserApi(id) {
  return apiFetch(`/users/${id}`, {
    method: 'DELETE',
  });
}

export function resetUserPasswordApi(id, password) {
  return apiFetch(`/users/${id}/password`, {
    method: 'PATCH',
    body: JSON.stringify({ password }),
  });
}
