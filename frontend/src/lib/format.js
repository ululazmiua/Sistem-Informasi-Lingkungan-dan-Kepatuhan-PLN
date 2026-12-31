export function getInitials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function formatRupiah(val) {
  const num = Number(val);
  if (Number.isNaN(num)) return '-';
  return 'Rp ' + num.toLocaleString('id-ID');
}

export function getFieldTypeLabel(type) {
  const map = {
    currency: 'Keuangan Rp',
    temperature: 'Suhu °C',
    number: 'Angka',
    text: 'Teks',
    textarea: 'Catatan',
    select: 'Pilihan',
    date: 'Tanggal',
    file: 'Lampiran',
  };
  return map[type] || type;
}

export function getRoleHomePath() {
  return '/dashboard';
}

export const UNIT_LEVEL_LABELS = {
  induk: 'Unit Induk',
  pelaksana: 'Unit Pelaksana',
  layanan: 'Unit Layanan',
};

// Awalan hirarki untuk pilihan <option>, yang tidak bisa diberi gaya
export function unitOptionPrefix(depth = 0) {
  return depth > 0 ? `${'\u00A0'.repeat((depth - 1) * 5)}└─ ` : '';
}

export function sortUnitsHierarchically(units = []) {
  const byParent = new Map();
  units.forEach((u) => {
    const key = u.parentId || 'ROOT';
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key).push(u);
  });

  const result = [];
  const visited = new Set();

  function walk(parentKey, depth) {
    const children = byParent.get(parentKey) || [];
    children.forEach((child) => {
      if (visited.has(child.id)) return;
      visited.add(child.id);
      result.push({ ...child, depth });
      walk(child.id, depth + 1);
    });
  }

  walk('ROOT', 0);
  // Add any orphans whose parent wasn't found
  units.forEach((u) => {
    if (!visited.has(u.id)) {
      result.push({ ...u, depth: u.level === 'induk' ? 0 : u.level === 'pelaksana' ? 1 : 2 });
    }
  });
  return result;
}

export function getTodayDateString() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const WEEKDAY_OPTIONS = [
  { value: 1, label: 'Senin' },
  { value: 2, label: 'Selasa' },
  { value: 3, label: 'Rabu' },
  { value: 4, label: 'Kamis' },
  { value: 5, label: 'Jumat' },
  { value: 6, label: 'Sabtu' },
  { value: 7, label: 'Minggu' },
];

export function formatTaskDeadline(task) {
  if (!task) return '-';
  if (task.deadlineLabel) return task.deadlineLabel;
  const time = task.deadlineTime || '23:59';
  if (task.period === 'Harian') return `Setiap hari pukul ${time}`;
  if (task.period === 'Mingguan') {
    const day = WEEKDAY_OPTIONS.find((d) => d.value === Number(task.deadlineDay))?.label || 'Senin';
    return `Setiap ${day} pukul ${time}`;
  }
  if (task.period === 'Bulanan') {
    return `Setiap tanggal ${task.deadlineDay || 1} pukul ${time}`;
  }
  return task.deadline ? `${task.deadline} pukul ${time}` : '-';
}

function parseHHMM(hhmm) {
  if (!hhmm || typeof hhmm !== 'string' || !hhmm.includes(':')) return [23, 59];
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return [23, 59];
  return [h, m];
}

export function isTaskDeadlinePassed(task) {
  if (!task) return false;
  const now = new Date();
  const [h, m] = parseHHMM(task.deadlineTime || '23:59');

  if (task.period === 'Harian') {
    const due = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 59);
    return now > due;
  }

  if (task.period === 'Mingguan') {
    if (task.deadlineDates && Object.keys(task.deadlineDates).length > 0) {
      const weekIdx = Math.min(4, Math.floor((now.getDate() - 1) / 7) + 1);
      const dateStr = task.deadlineDates[`M${weekIdx}`];
      if (!dateStr) return false;
      const [yy, mm, dd] = dateStr.split('-').map((n) => parseInt(n, 10));
      if (Number.isNaN(yy) || Number.isNaN(mm) || Number.isNaN(dd)) return false;
      const due = new Date(yy, mm - 1, dd, h, m, 59);
      return now > due;
    }
    const targetISO = Number(task.deadlineDay) || 5;
    const currentISO = now.getDay() === 0 ? 7 : now.getDay();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (currentISO - 1));
    const due = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + (targetISO - 1), h, m, 59);
    return now > due;
  }

  if (task.period === 'Bulanan') {
    if (task.deadlineDates && Object.keys(task.deadlineDates).length > 0) {
      const dateStr = task.deadlineDates[`B${now.getMonth() + 1}`];
      if (!dateStr) return false;
      const [yy, mm, dd] = dateStr.split('-').map((n) => parseInt(n, 10));
      if (Number.isNaN(yy) || Number.isNaN(mm) || Number.isNaN(dd)) return false;
      const due = new Date(yy, mm - 1, dd, h, m, 59);
      return now > due;
    }
    let targetDay = Number(task.deadlineDay) || 28;
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    if (targetDay > lastDay) targetDay = lastDay;
    const due = new Date(now.getFullYear(), now.getMonth(), targetDay, h, m, 59);
    return now > due;
  }

  if ((task.period === 'Tahunan' || task.period === 'Insidental') && task.deadline) {
    const [yy, mm, dd] = task.deadline.split('-').map((n) => parseInt(n, 10));
    if (Number.isNaN(yy) || Number.isNaN(mm) || Number.isNaN(dd)) return false;
    const due = new Date(yy, mm - 1, dd, h, m, 59);
    return now > due;
  }

  return isDeadlinePassed(task.deadline);
}

export function isDeadlinePassed(deadline) {
  if (!deadline) return false;
  return getTodayDateString() > deadline;
}

function getISOWeekKey(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${weekNo}`;
}

export function isSubmittedInCurrentPeriod(period, submittedAtStr) {
  if (!submittedAtStr) return false;
  const subDate = new Date(submittedAtStr.replace(' ', 'T'));
  if (Number.isNaN(subDate.getTime())) return false;
  const now = new Date();

  if (period === 'Harian') {
    return (
      subDate.getFullYear() === now.getFullYear() &&
      subDate.getMonth() === now.getMonth() &&
      subDate.getDate() === now.getDate()
    );
  }
  if (period === 'Mingguan') {
    return getISOWeekKey(subDate) === getISOWeekKey(now);
  }
  if (period === 'Bulanan') {
    return subDate.getFullYear() === now.getFullYear() && subDate.getMonth() === now.getMonth();
  }
  if (period === 'Insidental') {
    return true;
  }
  return (
    subDate.getFullYear() === now.getFullYear() &&
    subDate.getMonth() === now.getMonth() &&
    subDate.getDate() === now.getDate()
  );
}

export function getPeriodLabel(period) {
  if (period === 'Harian') return 'hari ini';
  if (period === 'Mingguan') return 'minggu ini';
  if (period === 'Bulanan') return 'bulan ini';
  return 'periode ini';
}

export const ROLE_LABELS = {
  master: 'Master',
  verifikator: 'Verifikator',
  staf: 'Admin',
};

export function isUnitAssigned(targetUnits, unitId) {
  return (targetUnits || []).some((t) => t === 'ALL' || t === unitId);
}

// Pilihan filter tahun, otomatis bertambah setiap tahun
export function getYearOptions() {
  const last = new Date().getFullYear() + 1;
  return Array.from({ length: last - 2025 + 1 }, (_, i) => 2025 + i);
}

// Memeriksa apakah unit sama dengan ancestorId atau berada di bawahnya
export function isUnitWithin(unitId, ancestorId, units = []) {
  const visited = new Set();
  let current = unitId;
  while (current && !visited.has(current)) {
    if (current === ancestorId) return true;
    visited.add(current);
    const id = current;
    current = units.find((u) => u.id === id)?.parentId;
  }
  return false;
}

// Memeriksa apakah unit adalah unit akun sendiri atau berada di bawahnya
function isWithinUserUnit(user, unitId, units) {
  return Boolean(user?.unitId) && isUnitWithin(unitId, user.unitId, units);
}

// Master boleh memverifikasi semua unit, verifikator hanya unitnya sendiri dan unit di bawahnya
export function canVerifyUnit(user, unitId, units = []) {
  return user?.role === 'master' || (user?.role === 'verifikator' && isWithinUserUnit(user, unitId, units));
}

// Master boleh mengisi semua unit, akun lain hanya unitnya sendiri dan unit di bawahnya
export function canFillUnit(user, unitId, units = []) {
  return user?.role === 'master' || isWithinUserUnit(user, unitId, units);
}
