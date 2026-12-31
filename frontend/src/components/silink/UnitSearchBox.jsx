import React, { useEffect, useId, useRef, useState } from 'react';
import { UnitLevelBadge } from '../common/UnitLabel';

/**
 * Kolom pencarian unit dengan daftar hasil yang bisa langsung ditekan.
 * onSearch dipanggil saat teks berubah, onSelect saat satu unit dipilih.
 */
export default function UnitSearchBox({ label, units, search, onSearch, onSelect, inputClass = '' }) {
  const listId = useId();
  const listRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const query = search.trim().toLowerCase();
  const matches = units.filter(
    (u) => !query || u.name.toLowerCase().includes(query) || (u.code || '').toLowerCase().includes(query)
  );

  useEffect(() => {
    if (open) listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  function choose(unit) {
    onSelect(unit.id);
    onSearch('');
    setOpen(false);
    setActive(0);
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) setOpen(true);
      else if (matches.length > 0) {
        setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length);
      }
    } else if (e.key === 'Enter' && open && matches[active]) {
      e.preventDefault();
      choose(matches[active]);
    }
  }

  return (
    <div className="relative flex-1 min-w-[180px]">
      <input
        type="text"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={search}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onSearch(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
        placeholder="Cari unit..."
        className={`${inputClass} w-full focus:border-[#0F766E] focus:outline-none`}
      />
      {open && (
        // preventDefault menjaga fokus tetap di kolom agar daftar tidak tertutup sebelum pilihan ditekan
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-md border border-zinc-200 bg-white shadow-lg"
        >
          <ul ref={listRef} id={listId} role="listbox" aria-label={label} className="max-h-60 overflow-y-auto py-1">
            {matches.map((u, i) => (
              <li
                key={u.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(u)}
                className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs ${
                  i === active ? 'bg-[#E6F4F1]' : ''
                }`}
              >
                <span className="min-w-0 truncate">
                  <span className="font-semibold text-zinc-900">{u.name}</span>
                  <span className="ml-2 font-mono text-[10px] text-zinc-500">{u.code}</span>
                </span>
                <UnitLevelBadge level={u.level} />
              </li>
            ))}
          </ul>
          {matches.length === 0 && <div className="px-3 py-3 text-xs text-zinc-500">Unit tidak ditemukan.</div>}
        </div>
      )}
    </div>
  );
}
