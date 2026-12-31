import React, { useState, useEffect, useMemo } from 'react';
import { X, Trash2, ChevronDown, ChevronRight } from 'lucide-react';
import { createTaskApi } from '../../lib/api/taskApi';
import { UnitLevelBadge } from './UnitLabel';
import { useToast } from '../../lib/alert';

const MONTH_LABELS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function defaultMonthlyDates(year) {
  const map = {};
  for (let m = 1; m <= 12; m++) {
    const lastDay = new Date(year, m, 0).getDate();
    map[`B${m}`] = `${year}-${pad2(m)}-${pad2(Math.min(28, lastDay))}`;
  }
  return map;
}

function defaultWeeklyDates() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const lastDay = new Date(y, m, 0).getDate();
  return {
    M1: `${y}-${pad2(m)}-${pad2(Math.min(7, lastDay))}`,
    M2: `${y}-${pad2(m)}-${pad2(Math.min(14, lastDay))}`,
    M3: `${y}-${pad2(m)}-${pad2(Math.min(21, lastDay))}`,
    M4: `${y}-${pad2(m)}-${pad2(lastDay)}`,
  };
}

export default function TaskBuilderModal({ open, units = [], onClose, onCreated }) {
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [period, setPeriod] = useState('Bulanan');
  const [deadlineDate, setDeadlineDate] = useState('');
  const [deadlineTime, setDeadlineTime] = useState('17:00');
  const [weeklyDates, setWeeklyDates] = useState({});
  const [monthlyDates, setMonthlyDates] = useState({});
  const [allUnits, setAllUnits] = useState(true);
  const [selectedUnits, setSelectedUnits] = useState([]);
  const [expandedUnits, setExpandedUnits] = useState({});
  const [fields, setFields] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      const now = new Date();
      setTitle('');
      setDescription('');
      setPeriod('Bulanan');
      setDeadlineDate(now.toISOString().slice(0, 10));
      setDeadlineTime('17:00');
      setWeeklyDates(defaultWeeklyDates());
      setMonthlyDates(defaultMonthlyDates(now.getFullYear()));
      setAllUnits(true);
      setSelectedUnits(units.map((u) => u.id));
      // Expand top-level induk by default so hierarchy is visible
      const exp = {};
      units.forEach((u) => {
        if (u.level === 'induk') exp[u.id] = false;
      });
      setExpandedUnits(exp);
      setFields([
        { id: 'f_1', label: 'Keterangan Singkat', type: 'textarea', unit: '', optionsText: '', required: false },
        { id: 'f_2', label: 'Dokumen Laporan', type: 'file', unit: '', optionsText: '', required: true },
      ]);
    }
  }, [open, units]);

  const childrenMap = useMemo(() => {
    const map = new Map();
    units.forEach((u) => {
      const key = u.parentId || 'ROOT';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(u);
    });
    return map;
  }, [units]);

  function getDescendants(unitId) {
    const res = [];
    const direct = childrenMap.get(unitId) || [];
    direct.forEach((child) => {
      res.push(child.id);
      res.push(...getDescendants(child.id));
    });
    return res;
  }

  function handleToggleUnit(unit) {
    const isSelected = selectedUnits.includes(unit.id);
    const hasChildren = (childrenMap.get(unit.id) || []).length > 0;
    if (!isSelected) {
      // Checking a unit reveals its children below it
      if (hasChildren) {
        setExpandedUnits((prev) => ({ ...prev, [unit.id]: true }));
      }
      setSelectedUnits((prev) => Array.from(new Set([...prev, unit.id])));
    } else {
      // Unchecking a unit unchecks it (and optionally leaves children unchecked)
      const desc = getDescendants(unit.id);
      const removeSet = new Set([unit.id, ...desc]);
      setSelectedUnits((prev) => prev.filter((id) => !removeSet.has(id)));
    }
  }

  function renderUnitTree(parentKey, depth = 0) {
    const nodes = childrenMap.get(parentKey) || [];
    if (nodes.length === 0) return null;
    return nodes.map((u) => {
      const children = childrenMap.get(u.id) || [];
      const isExpanded = Boolean(expandedUnits[u.id]);
      const isChecked = allUnits || selectedUnits.includes(u.id);
      return (
        <div key={u.id} className="space-y-1">
          <div
            className="flex items-center justify-between gap-2 bg-white border border-zinc-200 rounded px-2.5 py-1.5"
            style={{ marginLeft: `${depth * 20}px` }}
          >
            <label className="flex items-center gap-2 text-xs cursor-pointer flex-1 min-w-0">
              <input
                type="checkbox"
                disabled={allUnits}
                checked={isChecked}
                onChange={() => handleToggleUnit(u)}
                className="accent-[#0F766E] w-3.5 h-3.5 shrink-0"
              />
              <span className="truncate">
                <strong className="font-mono text-[11px]">{u.code}</strong> {u.name}
              </span>
              <UnitLevelBadge level={u.level} />
            </label>
            {children.length > 0 && (
              <button
                type="button"
                onClick={() => setExpandedUnits((prev) => ({ ...prev, [u.id]: !prev[u.id] }))}
                className="p-0.5 text-zinc-500 hover:text-zinc-900 cursor-pointer"
                title={isExpanded ? 'Tutup sub-unit' : 'Lihat sub-unit'}
              >
                {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
          {children.length > 0 && (isExpanded || (!allUnits && selectedUnits.includes(u.id))) && (
            <div className="space-y-1">{renderUnitTree(u.id, depth + 1)}</div>
          )}
        </div>
      );
    });
  }

  if (!open) return null;

  function addField() {
    setFields((prev) => [
      ...prev,
      { id: `f_${Date.now()}`, label: '', type: 'text', unit: '', optionsText: '', required: true },
    ]);
  }

  function removeField(idx) {
    setFields((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateField(idx, key, val) {
    setFields((prev) => prev.map((item, i) => (i === idx ? { ...item, [key]: val } : item)));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (fields.length === 0) {
      showToast('Tambahkan minimal 1 kolom input.', 'err');
      return;
    }
    const targetUnits = allUnits ? ['ALL'] : selectedUnits;
    if (targetUnits.length === 0) {
      showToast('Pilih minimal 1 target unit.', 'err');
      return;
    }

    let deadlineDates = null;
    if (period === 'Mingguan') deadlineDates = weeklyDates;
    if (period === 'Bulanan') deadlineDates = monthlyDates;

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || 'Isi seluruh kolom laporan sesuai ketentuan.',
        period,
        deadline: period === 'Insidental' || period === 'Tahunan' ? deadlineDate : '2099-12-31',
        deadlineTime,
        deadlineDates,
        targetUnits,
        fields: fields.map((f, i) => ({
          id: `f_${Date.now()}_${i}`,
          label: f.label.trim(),
          type: f.type,
          unit: f.type === 'number' ? f.unit.trim() : '',
          options:
            f.type === 'select'
              ? f.optionsText
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [],
          required: f.required,
        })),
      };
      await createTaskApi(payload);
      showToast(`Tugas "${payload.title}" berhasil dibuat.`);
      onClose();
      if (onCreated) onCreated();
    } catch (err) {
      showToast(err.message || 'Gagal membuat tugas laporan.', 'err');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white border border-zinc-200 rounded-lg w-full max-w-3xl max-h-[92vh] flex flex-col z-10 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
              TAMBAH TUGAS LAPORAN
            </div>
            <h3 className="text-sm font-bold text-zinc-900">Buat Tugas Laporan Kepatuhan Lainnya</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-zinc-500 hover:text-zinc-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Judul Tugas Laporan <span className="text-crimson">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Surat Pernyataan Tidak Ada Ceceran Limbah B3"
                className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Instruksi Singkat
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Arahan pengisian untuk unit..."
                className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Periode Pelaporan
              </label>
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded focus:border-[#0F766E] focus:outline-none"
              >
                <option value="Harian">Harian</option>
                <option value="Mingguan">Mingguan (Pilih tanggal tiap minggu)</option>
                <option value="Bulanan">Bulanan (Pilih tanggal tiap bulan)</option>
                <option value="Tahunan">Tahunan (Pilih tanggal)</option>
                <option value="Insidental">Insidental (Sekali waktu)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Jam Batas Unggah <span className="text-crimson">*</span>
              </label>
              <input
                type="time"
                required
                value={deadlineTime}
                onChange={(e) => setDeadlineTime(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          {/* Calendar Deadlines per Period */}
          {period === 'Mingguan' && (
            <div className="border border-zinc-200 bg-zinc-50 rounded-lg p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-zinc-800">
                Tanggal Deadline per Minggu (Kalender)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {[1, 2, 3, 4].map((w) => (
                  <div key={w}>
                    <label className="block text-[11px] text-zinc-500 mb-1">Minggu {w}</label>
                    <input
                      type="date"
                      required
                      value={weeklyDates[`M${w}`] || ''}
                      onChange={(e) =>
                        setWeeklyDates((prev) => ({ ...prev, [`M${w}`]: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-zinc-200 rounded"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {period === 'Bulanan' && (
            <div className="border border-zinc-200 bg-zinc-50 rounded-lg p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-zinc-800">
                Tanggal Deadline per Bulan (Kalender)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {MONTH_LABELS.map((mName, idx) => {
                  const key = `B${idx + 1}`;
                  return (
                    <div key={key}>
                      <label className="block text-[11px] text-zinc-500 mb-1">{mName}</label>
                      <input
                        type="date"
                        required
                        value={monthlyDates[key] || ''}
                        onChange={(e) =>
                          setMonthlyDates((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-zinc-200 rounded"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {(period === 'Tahunan' || period === 'Insidental') && (
            <div className="border border-zinc-200 bg-zinc-50 rounded-lg p-3.5">
              <label className="block text-xs font-semibold text-zinc-800 mb-1.5">
                Tanggal Deadline {period === 'Tahunan' ? 'Tahunan' : 'Insidental'} (Kalender){' '}
                <span className="text-crimson">*</span>
              </label>
              <input
                type="date"
                required
                value={deadlineDate}
                onChange={(e) => setDeadlineDate(e.target.value)}
                className="w-full sm:w-64 px-3 py-2 text-xs font-mono bg-white border border-zinc-200 rounded"
              />
            </div>
          )}

          {/* Hierarchical Target Unit Picker */}
          <div className="border border-zinc-200 bg-zinc-50 rounded-lg p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-zinc-800">Target Unit (Hirarki)</span>
                <div className="text-[11px] text-zinc-500">
                  Pilih Unit Induk untuk membuka dan mencentang Unit Pelaksana / Layanan di bawahnya.
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={allUnits}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAllUnits(checked);
                    if (checked) {
                      setSelectedUnits(units.map((u) => u.id));
                    } else {
                      setSelectedUnits([]);
                    }
                  }}
                  className="accent-[#0F766E] w-3.5 h-3.5"
                />
                <span>Semua Unit</span>
              </label>
            </div>
            <div className="space-y-1.5 pt-1 max-h-56 overflow-y-auto">
              {renderUnitTree('ROOT', 0)}
            </div>
          </div>

          {/* Dynamic Fields */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-2">
              <div>
                <div className="text-xs font-semibold text-zinc-800">Kolom Input</div>
                <div className="text-[11px] text-zinc-500">
                  Atur kolom apa saja yang perlu diisi atau diunggah oleh unit.
                </div>
              </div>
              <button
                type="button"
                onClick={addField}
                className="px-3 py-1.5 bg-[#0F766E] hover:bg-[#0D2B27] text-white rounded text-[11px] font-semibold shrink-0 cursor-pointer"
              >
                + Tambah Kolom
              </button>
            </div>

            <div className="space-y-2.5">
              {fields.map((f, idx) => (
                <div key={f.id} className="p-3 bg-zinc-50 border border-zinc-200 rounded space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-5">
                      <input
                        type="text"
                        required
                        value={f.label}
                        onChange={(e) => updateField(idx, 'label', e.target.value)}
                        placeholder="Nama Kolom"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-200 rounded"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <select
                        value={f.type}
                        onChange={(e) => updateField(idx, 'type', e.target.value)}
                        className="w-full px-2 py-1.5 text-xs bg-white border border-zinc-200 rounded"
                      >
                        <option value="file">Unggah Dokumen</option>
                        <option value="text">Teks Singkat</option>
                        <option value="textarea">Catatan Panjang</option>
                        <option value="number">Angka / Kuantitas</option>
                        <option value="currency">Keuangan (Rp)</option>
                        <option value="temperature">Suhu (°C)</option>
                        <option value="select">Pilihan (Dropdown)</option>
                        <option value="date">Tanggal</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2 flex items-center gap-1.5">
                      <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={f.required}
                          onChange={(e) => updateField(idx, 'required', e.target.checked)}
                          className="accent-[#0F766E]"
                        />
                        <span>Wajib</span>
                      </label>
                    </div>
                    <div className="sm:col-span-1 text-right">
                      <button
                        type="button"
                        onClick={() => removeField(idx)}
                        className="p-1 text-crimson hover:bg-rose-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {f.type === 'number' && (
                    <input
                      type="text"
                      value={f.unit}
                      onChange={(e) => updateField(idx, 'unit', e.target.value)}
                      placeholder="Satuan (contoh: orang, liter, kg, %)"
                      className="w-full sm:w-64 px-2.5 py-1 text-[11px] bg-white border border-zinc-200 rounded"
                    />
                  )}

                  {f.type === 'select' && (
                    <input
                      type="text"
                      required
                      value={f.optionsText}
                      onChange={(e) => updateField(idx, 'optionsText', e.target.value)}
                      placeholder="Daftar opsi pisah koma (contoh: Normal, Waspada, Kritis)"
                      className="w-full px-2.5 py-1 text-[11px] bg-white border border-zinc-200 rounded"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold border border-zinc-200 rounded bg-white cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-[#0F766E] hover:bg-[#0D2B27] disabled:opacity-60 text-white rounded text-xs font-semibold cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Tugas Laporan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
