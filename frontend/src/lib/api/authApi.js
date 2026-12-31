import { apiFetch } from './http';

export function loginApi(username, password) {
  return apiFetch('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function getMeApi() {
  return apiFetch('/auth/me');
}
