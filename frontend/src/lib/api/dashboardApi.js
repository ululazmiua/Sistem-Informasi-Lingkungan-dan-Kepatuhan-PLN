import { apiFetch } from './http';

export function getDashboardSummaryApi() {
  return apiFetch('/dashboard/summary');
}

export function getDashboardChartApi(mode = 'monthly', unitId = 'ALL') {
  const qs = new URLSearchParams({ mode, unitId });
  return apiFetch(`/dashboard/chart?${qs.toString()}`);
}
