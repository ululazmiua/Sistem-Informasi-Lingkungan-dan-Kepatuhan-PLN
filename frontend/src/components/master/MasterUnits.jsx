import React, { useEffect, useState, useCallback, useMemo } from 'react';
import SilinkLayout from '../SilinkLayout';
import { getUnitsApi, createUnitApi, updateUnitApi, deleteUnitApi } from '../../lib/api/unitApi';
import { sortUnitsHierarchically } from '../../lib/format';
import { useUnitCollapse } from '../../lib/useUnitCollapse';
import UnitLabel, { UnitLevelBadge, unitRowClass } from '../common/UnitLabel';
import { useToast } from '../../lib/alert';

export default function MasterUnits({ user, onLogout }) {
  const { showToast } = useToast();
  const [units, setUnits] = useState([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [level, setLevel] = useState('pelaksana');
  const [parentId, setParentId] = useState('');
  const [location, setLocation] = useState('');
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState(null); // unit yang sedang diedit

  const isMaster = user?.role === 'master';

  const loadUnits = useCallback(async () => {
    try {
      const data = await getUnitsApi();
      setUnits(data || []);
    } catch (err) {
      showToast(err.message || 'Gagal memuat daftar unit.', 'err');
    }
  }, [showToast]);

  useEffect(() => {
    loadUnits();
  }, [loadUnits]);

  const hierarchicalUnits = useMemo(() => sortUnitsHierarchically(units), [units]);
  const unitCollapse = useUnitCollapse(hierarchicalUnits);

  const parentCandidates = useMemo(() => {
    if (level === 'pelaksana') return units.filter((u) => u.level === 'induk');
    if (level === 'layanan') return units.filter((u) => u.level === 'pelaksana');
    return [];
  }, [units, level]);

  useEffect(() => {
    if (parentCandidates.length > 0) {
      setParentId(parentCandidates[0].id);
    } else {
      setParentId('');
    }
  }, [level, parentCandidates]);

  async function handleAdd(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await createUnitApi({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        level,
        parentId: level === 'induk' ? null : parentId || null,
        location: location.trim(),
      });
      showToast(`Unit ${name} (${code.toUpperCase()}) berhasil ditambahkan.`);
      setName('');
      setCode('');
      setLocation('');
      loadUnits();
    } catch (err) {
      showToast(err.message || 'Gagal menambahkan unit.', 'err');
    } finally {
      setSaving(false);
    }
  }

  function openEdit(unit) {
    setEditForm({
      id: unit.id,
      title: unit.name,
      name: unit.name,
      code: unit.code,
      level: unit.level,
      parentId: unit.parentId || '',
      location: unit.location || '',
      originalParentId: unit.parentId || '',
      hasChildren: units.some((u) => u.parentId === unit.id),
    });
  }

  const editParents = editForm
    ? units.filter(
        (u) =>
          u.id !== editForm.id &&
          (u.level === (editForm.level === 'pelaksana' ? 'induk' : 'pelaksana') || u.id === editForm.parentId)
      )
    : [];

  async function handleEdit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateUnitApi(editForm.id, {
        name: editForm.name.trim(),
        code: editForm.code.trim().toUpperCase(),
        level: editForm.level,
        parentId: editForm.level === 'induk' ? null : editForm.parentId || null,
        location: editForm.location.trim(),
      });
      showToast(`Unit ${editForm.name.trim()} berhasil diperbarui.`);
      setEditForm(null);
      loadUnits();
    } catch (err) {
      showToast(err.message || 'Gagal memperbarui unit.', 'err');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    try {
      await deleteUnitApi(id);
      showToast('Unit telah dihapus.', 'warn');
      loadUnits();
    } catch (err) {
      showToast(err.message || 'Gagal menghapus unit.', 'err');
    }
  }

  return (
    <SilinkLayout
      user={user}
      breadcrumb="SILINK / Pengaturan / Kelola Unit"
      title="Kelola Unit Hirarki"
      onLogout={onLogout}
    >
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Kelola Unit</h1>
          <p className="text-sm text-zinc-500 mt-1">
            Daftar unit PLN secara berjenjang: Unit Induk, Unit Pelaksana (UP3), dan Unit Layanan (ULP).
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {isMaster && (
            <div className="lg:col-span-4 bg-white border border-zinc-200 rounded-lg p-5 h-fit">
              <div className="border-b border-zinc-200 pb-3 mb-4">
                <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                  TAMBAH UNIT BARU
                </div>
                <h3 className="text-sm font-bold text-zinc-900">Registrasi Unit PLN</h3>
              </div>
              <form onSubmit={handleAdd} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Tingkatan Unit <span className="text-crimson">*</span>
                  </label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded focus:border-[#0F766E] focus:outline-none"
                  >
                    <option value="induk">Unit Induk (UID / UIW)</option>
                    <option value="pelaksana">Unit Pelaksana (UP3)</option>
                    <option value="layanan">Unit Layanan (ULP)</option>
                  </select>
                </div>

                {level !== 'induk' && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Induk Langsung ({level === 'pelaksana' ? 'Unit Induk' : 'Unit Pelaksana'})
                    </label>
                    <select
                      value={parentId}
                      onChange={(e) => setParentId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded focus:border-[#0F766E] focus:outline-none"
                    >
                      {parentCandidates.length === 0 && <option value="">-- Tidak ada induk --</option>}
                      {parentCandidates.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} — {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Nama Unit <span className="text-crimson">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: ULP Lambaro"
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Kode Unit <span className="text-crimson">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="ULP-LBR"
                    className="w-full px-3 py-2 text-xs font-mono uppercase bg-zinc-50 border border-zinc-200 rounded focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Wilayah / Lokasi <span className="text-crimson">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Kab. Aceh Besar"
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2.5 bg-[#0F766E] hover:bg-[#0D2B27] disabled:opacity-60 text-white rounded font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : '+ Tambah Unit'}
                </button>
              </form>
            </div>
          )}

          <div
            className={`${
              isMaster ? 'lg:col-span-8' : 'lg:col-span-12'
            } bg-white border border-zinc-200 rounded-lg overflow-x-auto h-fit`}
          >
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 font-mono text-[10px] uppercase text-zinc-500">
                  <th className="px-4 py-3">Struktur Hirarki Unit</th>
                  <th className="px-4 py-3">Tingkatan</th>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Lokasi</th>
                  <th className="px-4 py-3">Personel</th>
                  {isMaster && <th className="px-4 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {hierarchicalUnits.length === 0 ? (
                  <tr>
                    <td colSpan={isMaster ? 6 : 5} className="px-4 py-8 text-center font-mono text-xs text-zinc-500">
                      Belum ada unit kerja terdaftar.
                    </td>
                  </tr>
                ) : (
                  hierarchicalUnits.filter((u) => unitCollapse.isVisible(u.id)).map((unit) => (
                    <tr key={unit.id} className={unitRowClass(unit.level)}>
                      <td className="px-4 py-3 font-semibold text-zinc-900">
                        <UnitLabel unit={unit} showMeta={false} collapse={unitCollapse.propsFor(unit.id)} />
                      </td>
                      <td className="px-4 py-3">
                        <UnitLevelBadge level={unit.level} />
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-zinc-700">{unit.code}</td>
                      <td className="px-4 py-3 text-zinc-600">{unit.location}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-zinc-600">
                        {unit.memberCount || 0} akun
                      </td>
                      {isMaster && (
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(unit)}
                            className="px-2.5 py-1 border border-zinc-200 hover:border-[#0F766E] hover:text-[#0F766E] rounded font-mono text-[10px] uppercase cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(unit.id)}
                            className="px-2.5 py-1 border border-zinc-200 hover:border-crimson hover:text-crimson rounded font-mono text-[10px] uppercase cursor-pointer"
                          >
                            Hapus
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {editForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={() => setEditForm(null)} />
          <form
            onSubmit={handleEdit}
            className="relative bg-white border border-zinc-200 rounded-lg w-full max-w-md max-h-full overflow-y-auto z-10 p-5 space-y-3.5"
          >
            <div className="border-b border-zinc-200 pb-3">
              <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">EDIT UNIT</div>
              <h3 className="text-sm font-bold text-zinc-900">{editForm.title}</h3>
            </div>
            <label className="block text-xs font-semibold text-zinc-700">
              Tingkatan Unit
              <select
                value={editForm.level}
                disabled={editForm.hasChildren}
                onChange={(e) => setEditForm({ ...editForm, level: e.target.value, parentId: '' })}
                className="mt-1 w-full px-3 py-2 text-xs font-normal bg-zinc-50 border border-zinc-200 rounded focus:border-[#0F766E] focus:outline-none disabled:opacity-60"
              >
                <option value="induk">Unit Induk (UID / UIW)</option>
                <option value="pelaksana">Unit Pelaksana (UP3)</option>
                <option value="layanan">Unit Layanan (ULP)</option>
              </select>
              {editForm.hasChildren && (
                <span className="block mt-1 text-[11px] font-normal text-zinc-500">
                  Tidak bisa diubah karena unit ini masih memiliki unit di bawahnya.
                </span>
              )}
            </label>
            {editForm.level !== 'induk' && (
              <label className="block text-xs font-semibold text-zinc-700">
                Induk Langsung ({editForm.level === 'pelaksana' ? 'Unit Induk' : 'Unit Pelaksana'})
                <select
                  value={editForm.parentId}
                  onChange={(e) => setEditForm({ ...editForm, parentId: e.target.value })}
                  className="mt-1 w-full px-3 py-2 text-xs font-normal bg-zinc-50 border border-zinc-200 rounded focus:border-[#0F766E] focus:outline-none"
                >
                  <option value="">-- Tanpa induk --</option>
                  {editParents.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
                {editForm.parentId !== editForm.originalParentId && (
                  <span className="block mt-1 text-[11px] font-normal text-zinc-500">
                    Hak upload dan verifikasi unit atasan akan mengikuti susunan baru.
                  </span>
                )}
              </label>
            )}
            {[
              ['Nama Unit', 'name', 150],
              ['Kode Unit', 'code', 20],
              ['Wilayah / Lokasi', 'location', 150],
            ].map(([label, key, max]) => (
              <label key={key} className="block text-xs font-semibold text-zinc-700">
                {label} <span className="text-crimson">*</span>
                <input
                  type="text"
                  required
                  maxLength={max}
                  value={editForm[key]}
                  onChange={(e) => setEditForm({ ...editForm, [key]: e.target.value })}
                  className={`mt-1 w-full px-3 py-2 text-xs font-normal bg-zinc-50 border border-zinc-200 rounded focus:border-[#0F766E] focus:outline-none ${key === 'code' ? 'font-mono uppercase' : ''}`}
                />
              </label>
            ))}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditForm(null)}
                className="px-4 py-2 text-xs border border-zinc-200 rounded cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 bg-[#0F766E] hover:bg-[#0D2B27] disabled:opacity-60 text-white rounded text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </SilinkLayout>
  );
}
