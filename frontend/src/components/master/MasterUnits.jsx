import React, { useEffect, useState, useCallback, useMemo } from 'react';
import SilinkLayout from '../SilinkLayout';
import { getUnitsApi, createUnitApi, deleteUnitApi } from '../../lib/api/unitApi';
import { sortUnitsHierarchically } from '../../lib/format';
import UnitLabel, { UnitLevelBadge } from '../common/UnitLabel';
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
                  hierarchicalUnits.map((unit) => (
                    <tr key={unit.id} className="hover:bg-zinc-50/70">
                      <td className="px-4 py-3 font-semibold text-zinc-900">
                        <UnitLabel unit={unit} showMeta={false} />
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
                        <td className="px-4 py-3 text-right">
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
    </SilinkLayout>
  );
}
