import { apiFetch } from './http';

export function getTasksApi() {
  return apiFetch('/tasks');
}

export function getTaskByIdApi(id) {
  return apiFetch(`/tasks/${id}`);
}

export function createTaskApi(data) {
  return apiFetch('/tasks', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function deleteTaskApi(id) {
  return apiFetch(`/tasks/${id}`, {
    method: 'DELETE',
  });
}

export function updateTaskUnitsApi(id, targetUnits) {
  return apiFetch(`/tasks/${id}/units`, {
    method: 'PUT',
    body: JSON.stringify({ targetUnits }),
  });
}
