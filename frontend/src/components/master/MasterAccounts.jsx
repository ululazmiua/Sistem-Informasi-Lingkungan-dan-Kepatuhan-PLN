import React, { useEffect, useState, useCallback } from 'react';
import SilinkLayout from '../SilinkLayout';
import { getUsersApi, createUserApi, updateUserApi, deleteUserApi, resetUserPasswordApi } from '../../lib/api/userApi';
import { getUnitsApi } from '../../lib/api/unitApi';
import { ROLE_LABELS, sortUnitsHierarchically, unitOptionPrefix } from '../../lib/format';
import { useToast } from '../../lib/alert';

export default function MasterAccounts({ user, onLogout }) {
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [units, setUnits] = useState([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('staf');
  const [unitId, setUnitId] = useState('');
  const [saving, setSaving] = useState(false);
  const [resetTarget, setResetTarget] = useState(null); // akun yang kata sandinya diganti
  const [editForm, setEditForm] = useState(null); // akun yang sedang diedit
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [usersData, unitsData] = await Promise.all([getUsersApi(), getUnitsApi()]);
      setUsers(usersData || []);
      setUnits(unitsData || []);
      if (unitsData?.length && !unitId) {
        setUnitId(unitsData[0].id);
      }
    } catch (err) {
      showToast(err.message || 'Gagal memuat data akun.', 'err');
    }
  }, [showToast, unitId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleAdd(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await createUserApi({ username: username.trim(), password, role, unitId });
      showToast(`Akun ${username.trim()} (${ROLE_LABELS[role]}) ditambahkan.`);
      setUsername('');
      setPassword('');
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menambahkan akun.', 'err');
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(id, payload, msg) {
    try {
      await updateUserApi(id, payload);
      showToast(msg);
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal memperbarui akun.', 'err');
    }
  }

  function openReset(account) {
    setResetTarget(account);
    setNewPassword('');
    setConfirmPassword('');
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showToast('Konfirmasi kata sandi tidak sama.', 'err');
      return;
    }
    setSaving(true);
    try {
      await resetUserPasswordApi(resetTarget.id, newPassword);
      showToast(`Kata sandi ${resetTarget.username} diganti.`);
      setResetTarget(null);
    } catch (err) {
      showToast(err.message || 'Gagal mengganti kata sandi.', 'err');
    } finally {
      setSaving(false);
    }
  }

  function openEdit(account) {
    setEditForm({
      id: account.id,
      title: account.username,
      username: account.username,
      role: account.role,
      unitId: account.unitId || '',
    });
  }

  async function handleEdit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateUserApi(editForm.id, {
        username: editForm.username.trim(),
        role: editForm.role,
        unitId: editForm.unitId,
      });
      showToast(`Akun ${editForm.username.trim().toLowerCase()} berhasil diperbarui.`);
      setEditForm(null);
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal memperbarui akun.', 'err');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    try {
      await deleteUserApi(id);
      showToast('Akun karyawan dihapus.', 'warn');
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menghapus akun.', 'err');
    }
  }

  return (
    <SilinkLayout
      user={user}
      breadcrumb="SILINK / Pengaturan / Kelola Akun"
      title="Kelola Akun Verifikator & Admin"
      onLogout={onLogout}
    >
      <div className="space-y-5">
        <div className="bg-card border border-borderDark p-5">
          <div className="border-b border-line pb-3 mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-widest text-secondary">
                MANAJEMEN KARYAWAN
              </div>
              <h3 className="text-sm font-bold text-ink">Tambah Akun Verifikator atau Admin</h3>
            </div>
            <button
              type="button"
              onClick={() => openReset(user)}
              className="px-2.5 py-1.5 border border-line hover:border-borderDark font-mono text-[10px] uppercase cursor-pointer"
            >
              Ganti Password Saya
            </button>
          </div>
          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-[10px] font-bold uppercase text-ink mb-1">Username</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin.bna"
                className="w-full px-2.5 py-2 text-xs font-mono bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-ink mb-1">Kata Sandi</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 karakter"
                className="w-full px-2.5 py-2 text-xs font-mono bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-ink mb-1">Peran</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono bg-paper border border-line focus:border-borderDark focus:outline-none"
              >
                <option value="staf">Admin</option>
                <option value="verifikator">Verifikator</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-ink mb-1">Penempatan Unit</label>
              <select
                value={unitId}
                required
                onChange={(e) => setUnitId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono bg-paper border border-line focus:border-borderDark focus:outline-none"
              >
                {units.length === 0 && <option value="">Belum ada unit</option>}
                {sortUnitsHierarchically(units).map((u) => (
                  <option key={u.id} value={u.id}>
                    {unitOptionPrefix(u.depth)}{u.code} — {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <button
                type="submit"
                disabled={saving || units.length === 0}
                className="w-full py-2 bg-ink hover:bg-zinc-800 disabled:opacity-60 text-white font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer"
              >
                {saving ? '...' : '+ Tambah'}
              </button>
            </div>
          </form>
        </div>

        <div className="bg-card border border-borderDark overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-borderDark bg-paper font-mono text-[10px] uppercase text-secondary">
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">Peran</th>
                <th className="px-4 py-3">Unit Penempatan</th>
                <th className="px-4 py-3">Status Akun</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center font-mono text-xs text-secondary">
                    Belum ada akun karyawan terdaftar.
                  </td>
                </tr>
              ) : (
                users.map((emp) => (
                  <tr key={emp.id} className={`hover:bg-paper/60 ${emp.active ? '' : 'opacity-60'}`}>
                    <td className="px-4 py-3">
                      <div className="font-bold text-ink">{emp.username}</div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={emp.role}
                        onChange={(e) =>
                          handleUpdate(emp.id, { role: e.target.value }, `Peran ${emp.username} diperbarui.`)
                        }
                        className="px-2 py-1 text-xs font-mono bg-paper border border-line focus:border-borderDark focus:outline-none"
                      >
                        <option value="verifikator">Verifikator</option>
                        <option value="staf">Admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={emp.unitId || ''}
                        onChange={(e) =>
                          handleUpdate(emp.id, { unitId: e.target.value }, `Unit ${emp.username} dipindahkan.`)
                        }
                        className="px-2 py-1 text-xs font-mono bg-paper border border-line focus:border-borderDark focus:outline-none"
                      >
                        {sortUnitsHierarchically(units).map((u) => (
                          <option key={u.id} value={u.id}>
                            {unitOptionPrefix(u.depth)}{u.code} — {u.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdate(
                            emp.id,
                            { active: !emp.active },
                            `Akun ${emp.username} sekarang ${!emp.active ? 'AKTIF' : 'NONAKTIF'}.`
                          )
                        }
                        className={`font-mono text-[10px] font-bold uppercase px-2.5 py-1 border transition-colors cursor-pointer ${
                          emp.active
                            ? 'bg-[#DCFCE7] text-[#166534] border-[#16A34A] hover:bg-[#FEE2E2] hover:text-[#991B1B] hover:border-crimson'
                            : 'bg-[#FEE2E2] text-[#991B1B] border-crimson hover:bg-[#DCFCE7] hover:text-[#166534] hover:border-[#16A34A]'
                        }`}
                      >
                        {emp.active ? 'AKTIF (NONAKTIFKAN)' : 'NONAKTIF (AKTIFKAN)'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openReset(emp)}
                        className="px-2.5 py-1 border border-line hover:border-borderDark font-mono text-[10px] uppercase cursor-pointer"
                      >
                        Reset Password
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(emp)}
                        className="px-2.5 py-1 border border-line hover:border-borderDark font-mono text-[10px] uppercase cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(emp.id)}
                        className="px-2.5 py-1 border border-line hover:border-crimson hover:text-crimson font-mono text-[10px] uppercase cursor-pointer"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={() => setResetTarget(null)} />
          <form
            onSubmit={handleResetPassword}
            className="relative bg-card border border-borderDark w-full max-w-sm z-10 p-5 space-y-3.5"
          >
            <div className="border-b border-line pb-3">
              <div className="font-mono text-[10px] uppercase tracking-widest text-secondary">GANTI KATA SANDI</div>
              <h3 className="text-sm font-bold text-ink">{resetTarget.username}</h3>
            </div>
            {[
              ['Kata Sandi Baru', newPassword, setNewPassword],
              ['Ulangi Kata Sandi Baru', confirmPassword, setConfirmPassword],
            ].map(([label, value, setValue]) => (
              <label key={label} className="block text-[10px] font-bold uppercase text-ink">
                {label}
                <input
                  type="password"
                  required
                  minLength={6}
                  maxLength={72}
                  autoComplete="new-password"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="Min. 6 karakter"
                  className="mt-1 w-full px-2.5 py-2 text-xs font-mono font-normal normal-case bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none"
                />
              </label>
            ))}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 text-xs border border-line cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 bg-ink hover:bg-zinc-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {editForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={() => setEditForm(null)} />
          <form
            onSubmit={handleEdit}
            className="relative bg-card border border-borderDark w-full max-w-sm z-10 p-5 space-y-3.5"
          >
            <div className="border-b border-line pb-3">
              <div className="font-mono text-[10px] uppercase tracking-widest text-secondary">EDIT AKUN</div>
              <h3 className="text-sm font-bold text-ink">{editForm.title}</h3>
            </div>
            <label className="block text-[10px] font-bold uppercase text-ink">
              Username
              <input
                type="text"
                required
                maxLength={120}
                autoComplete="off"
                value={editForm.username}
                onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                className="mt-1 w-full px-2.5 py-2 text-xs font-mono font-normal normal-case bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none"
              />
            </label>
            <label className="block text-[10px] font-bold uppercase text-ink">
              Peran
              <select
                value={editForm.role}
                onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                className="mt-1 w-full px-2.5 py-2 text-xs font-mono font-normal normal-case bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none"
              >
                <option value="staf">Admin</option>
                <option value="verifikator">Verifikator</option>
              </select>
            </label>
            <label className="block text-[10px] font-bold uppercase text-ink">
              Penempatan Unit
              <select
                required
                value={editForm.unitId}
                onChange={(e) => setEditForm({ ...editForm, unitId: e.target.value })}
                className="mt-1 w-full px-2.5 py-2 text-xs font-mono font-normal normal-case bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none"
              >
                <option value="">-- Pilih unit --</option>
                {sortUnitsHierarchically(units).map((u) => (
                  <option key={u.id} value={u.id}>
                    {unitOptionPrefix(u.depth)}{u.code} — {u.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditForm(null)}
                className="px-4 py-2 text-xs border border-line cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 bg-ink hover:bg-zinc-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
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
