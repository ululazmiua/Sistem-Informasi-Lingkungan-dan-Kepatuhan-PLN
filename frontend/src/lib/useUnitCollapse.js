import { useState } from 'react';

/**
 * Buka/tutup unit bawahan pada daftar hirarki.
 * list: unit yang tampil. allUnits: semua unit, untuk melacak atasan yang tidak ikut tampil.
 * disabled: saat pencarian/filter aktif, semua hasil ditampilkan apa adanya.
 */
export function useUnitCollapse(list = [], allUnits = list, disabled = false) {
  const [collapsedIds, setCollapsedIds] = useState([]);

  const listedIds = new Set(list.map((u) => u.id));
  const parentOf = new Map([...allUnits, ...list].map((u) => [u.id, u.parentId]));
  const descendantCount = new Map();
  const hiddenIds = new Set();

  list.forEach((unit) => {
    const seen = new Set([unit.id]);
    let parentId = unit.parentId;
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId);
      descendantCount.set(parentId, (descendantCount.get(parentId) || 0) + 1);
      if (listedIds.has(parentId) && collapsedIds.includes(parentId)) hiddenIds.add(unit.id);
      parentId = parentOf.get(parentId);
    }
  });

  return {
    expandAll: () => setCollapsedIds([]),
    isVisible: (id) => disabled || !hiddenIds.has(id),
    /** Properti `collapse` untuk UnitLabel */
    propsFor: (id) =>
      disabled
        ? undefined
        : {
            count: descendantCount.get(id) || 0,
            collapsed: collapsedIds.includes(id),
            onToggle: () =>
              setCollapsedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])),
          },
  };
}
