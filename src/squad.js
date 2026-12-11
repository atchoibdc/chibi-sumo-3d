// Pure squad-selection rules (no DOM) so they can be unit tested.

export const MIN_SQUAD = 2;
export const MAX_SQUAD = 10;

// Returns { ids: Set, error: string|null }. Never mutates the input set.
export function toggleSquadMember(selectedIds, id) {
  const ids = new Set(selectedIds);
  if (ids.has(id)) {
    if (ids.size <= MIN_SQUAD) {
      return { ids: new Set(selectedIds), error: `You need at least ${MIN_SQUAD} wrestlers to battle!` };
    }
    ids.delete(id);
    return { ids, error: null };
  }
  if (ids.size >= MAX_SQUAD) {
    return { ids: new Set(selectedIds), error: `Maximum ${MAX_SQUAD} wrestlers can enter the Dohyo!` };
  }
  ids.add(id);
  return { ids, error: null };
}

// Makes the champion part of the squad, bumping nobody out: if the squad is full the
// champion replaces the last non-champion member so "root for" always works.
export function ensureChampionInSquad(selectedIds, championId) {
  const ids = new Set(selectedIds);
  if (ids.has(championId)) return ids;
  if (ids.size >= MAX_SQUAD) {
    const removable = [...ids].reverse().find((id) => id !== championId);
    ids.delete(removable);
  }
  ids.add(championId);
  return ids;
}

export function pickRandomIds(roster, count, rng = Math.random) {
  const pool = roster.map((s) => s.id);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return new Set(pool.slice(0, Math.min(count, pool.length)));
}

export function isValidSquadSize(size) {
  return size >= MIN_SQUAD && size <= MAX_SQUAD;
}
