import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { useToast } from '../../lib/alert';

/**
 * Modal Master untuk menentukan laporan apa saja (nama bebas) yang ditugaskan ke satu unit.
 * documents: [{ key, name }]. Laporan baru dikirim dengan key kosong.
 */
export default function UnitDocumentsModal({ unit, documents = [], uploadedKeys = [], onSave, onClose }) {
  const { showToast } = useToast();
  const [items, setItems] = useState(() => documents.map((d) => ({ ...d, id: d.key })));
  const [saving, setSaving] = useState(false);

  const removedUploads = documents.filter(
    (d) => uploadedKeys.includes(d.key) && !items.some((it) => it.key === d.key)
  );

  function addItem() {
    setItems((prev) => [...prev, { id: `baru-${Date.now()}-${prev.length}`, key: '', name: '' }]);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const names = items.map((it) => it.name.trim().replace(/\s+/g, ' ').toLowerCase());
    if (names.length === 0 || names.some((n) => !n)) {
      showToast('Isi minimal 1 laporan dan lengkapi semua namanya.', 'err');
      return;
    }
    if (new Set(names).size !== names.length) {
      showToast('Nama laporan tidak boleh ganda.', 'err');
      return;
    }
    setSaving(true);
    try {
      await onSave(items.map(({ key, name }) => ({ key, name: name.trim() })));
      showToast(`Daftar laporan ${unit.name} disimpan.`);
      onClose();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan daftar laporan.', 'err');
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white border border-zinc-200 rounded-lg w-full max-w-md z-10 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-mono text-[10px] uppercase text-zinc-500">LAPORAN YANG DITUGASKAN</div>
            <h3 className="text-sm font-bold text-zinc-900">{unit.name}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="p-1 text-zinc-500 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3">
          <p className="text-xs text-zinc-500">
            Tulis nama laporan yang wajib diunggah unit ini. Daftar ini berlaku untuk semua tahun.
          </p>
          <div className="max-h-[45vh] overflow-y-auto space-y-2">
            {items.map((it, idx) => (
              <div key={it.id} className="flex items-center gap-2">
                <span className="w-5 font-mono text-[11px] text-zinc-400 text-right">{idx + 1}</span>
                <input
                  type="text"
                  autoFocus={!it.key}
                  maxLength={120}
                  value={it.name}
                  onChange={(e) =>
                    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, name: e.target.value } : x)))
                  }
                  placeholder="Nama laporan, contoh: UKL-UPL"
                  className="flex-1 min-w-0 px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded"
                />
                <button
                  type="button"
                  aria-label={`Hapus ${it.name || 'laporan'}`}
                  onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                  className="p-1.5 text-zinc-400 hover:text-crimson cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={items.length >= 30}
            onClick={addItem}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-dashed border-zinc-300 hover:border-[#0F766E] rounded text-xs font-semibold text-[#0F766E] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Laporan</span>
          </button>

          {removedUploads.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded px-3 py-2 text-xs text-amber-900">
              {removedUploads.map((d) => d.name).join(', ')} sudah punya file. File tidak dihapus, hanya
              disembunyikan, dan muncul lagi bila laporan ditambahkan dengan nama yang sama.
            </div>
          )}

          <div className="pt-3 border-t border-zinc-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs border border-zinc-200 rounded cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-[#0F766E] text-white text-xs font-semibold rounded cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
