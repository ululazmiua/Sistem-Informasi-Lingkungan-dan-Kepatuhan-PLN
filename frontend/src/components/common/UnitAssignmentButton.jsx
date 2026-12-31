import React, { useState } from 'react';
import { Building2, X } from 'lucide-react';
import { isUnitAssigned, sortUnitsHierarchically } from '../../lib/format';
import { useUnitCollapse } from '../../lib/useUnitCollapse';
import UnitLabel, { unitRowClass } from './UnitLabel';
import { useToast } from '../../lib/alert';

/**
 * Tombol + modal untuk memilih unit mana saja yang wajib mengisi suatu laporan.
 * targetUnits: ['ALL'] atau daftar id unit. onSave menerima format yang sama.
 */
export default function UnitAssignmentButton({ reportName, units = [], targetUnits, onSave }) {
  const { showToast } = useToast();
  const [selected, setSelected] = useState(null); // null = modal tertutup
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const sortedUnits = sortUnitsHierarchically(units);
  const query = search.trim().toLowerCase();
  const unitCollapse = useUnitCollapse(sortedUnits, units, Boolean(query));
  const visibleUnits = sortedUnits.filter((u) =>
    query
      ? u.name.toLowerCase().includes(query) || (u.code || '').toLowerCase().includes(query)
      : unitCollapse.isVisible(u.id)
  );
  const allSelected = Boolean(selected) && units.length > 0 && selected.length === units.length;

  function toggle(id) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handleSave() {
    if (selected.length === 0) {
      showToast('Pilih minimal 1 unit.', 'err');
      return;
    }
    setSaving(true);
    try {
      await onSave(allSelected ? ['ALL'] : selected);
      showToast(`Unit wajib lapor ${reportName} disimpan.`);
      setSelected(null);
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan unit wajib lapor.', 'err');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={units.length === 0}
        onClick={() => {
          setSearch('');
          setSelected(units.filter((u) => isUnitAssigned(targetUnits, u.id)).map((u) => u.id));
        }}
        className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-zinc-200 hover:border-[#0F766E] disabled:opacity-60 text-zinc-700 rounded-md text-xs font-semibold cursor-pointer"
      >
        <Building2 className="w-3.5 h-3.5" />
        <span>Atur Unit</span>
      </button>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={() => setSelected(null)} />
          <div className="relative bg-white border border-zinc-200 rounded-lg w-full max-w-md z-10 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-[10px] uppercase text-zinc-500">UNIT WAJIB LAPOR</div>
                <h3 className="text-sm font-bold text-zinc-900">{reportName}</h3>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="p-1 text-zinc-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-xs text-zinc-500">
                Centang unit yang mendapat tugas mengisi laporan ini. Unit tanpa centang tidak wajib dan tidak bisa mengisi.
              </p>
              <label className="flex items-center gap-2 text-xs font-semibold text-zinc-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={() => setSelected(allSelected ? [] : units.map((u) => u.id))}
                  className="accent-[#0F766E] w-3.5 h-3.5"
                />
                Semua unit (termasuk unit yang ditambahkan nanti)
              </label>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama atau kode unit..."
                aria-label="Cari unit"
                className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded focus:border-[#0F766E] focus:outline-none"
              />
              <div className="max-h-[45vh] overflow-y-auto border border-zinc-200 rounded divide-y divide-zinc-200">
                {visibleUnits.length === 0 && (
                  <div className="px-3 py-6 text-center text-xs text-zinc-500">Unit tidak ditemukan.</div>
                )}
                {visibleUnits.map((u) => (
                  <label
                    key={u.id}
                    className={`flex items-center gap-2 px-3 py-2 text-xs cursor-pointer ${unitRowClass(u.level)}`}
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(u.id)}
                      onChange={() => toggle(u.id)}
                      className="accent-[#0F766E] w-3.5 h-3.5 shrink-0"
                    />
                    <UnitLabel unit={u} collapse={unitCollapse.propsFor(u.id)} />
                  </label>
                ))}
              </div>
              <div className="pt-1 flex items-center justify-between gap-2">
                <span className="text-xs text-zinc-500">
                  {selected.length} dari {units.length} unit
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="px-4 py-2 text-xs border border-zinc-200 rounded cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="px-4 py-2 bg-[#0F766E] text-white text-xs font-semibold rounded cursor-pointer"
                  >
                    {saving ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
