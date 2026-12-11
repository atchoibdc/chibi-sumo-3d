import { describe, it, expect } from 'vitest';
import {
  MIN_SQUAD,
  MAX_SQUAD,
  toggleSquadMember,
  ensureChampionInSquad,
  pickRandomIds,
  isValidSquadSize
} from '../src/squad.js';

const ids = (n) => new Set(Array.from({ length: n }, (_, i) => `s${i}`));

describe('toggleSquadMember', () => {
  it('adds a wrestler when there is room', () => {
    const { ids: next, error } = toggleSquadMember(ids(3), 'new');
    expect(error).toBeNull();
    expect(next.has('new')).toBe(true);
    expect(next.size).toBe(4);
  });

  it('removes a wrestler when above the minimum', () => {
    const { ids: next, error } = toggleSquadMember(ids(3), 's0');
    expect(error).toBeNull();
    expect(next.has('s0')).toBe(false);
  });

  it('refuses to go below the minimum squad size', () => {
    const start = ids(MIN_SQUAD);
    const { ids: next, error } = toggleSquadMember(start, 's0');
    expect(error).toMatch(/at least/);
    expect(next.size).toBe(MIN_SQUAD);
  });

  it('refuses to exceed the maximum squad size', () => {
    const { ids: next, error } = toggleSquadMember(ids(MAX_SQUAD), 'extra');
    expect(error).toMatch(/Maximum/);
    expect(next.has('extra')).toBe(false);
  });

  it('does not mutate the input set', () => {
    const start = ids(4);
    toggleSquadMember(start, 'x');
    expect(start.size).toBe(4);
  });
});

describe('ensureChampionInSquad', () => {
  it('keeps the squad unchanged when the champion is already in it', () => {
    const start = ids(5);
    expect([...ensureChampionInSquad(start, 's2')]).toEqual([...start]);
  });

  it('adds the champion when there is space', () => {
    expect(ensureChampionInSquad(ids(5), 'champ').has('champ')).toBe(true);
  });

  it('swaps out another member when the squad is full', () => {
    const next = ensureChampionInSquad(ids(MAX_SQUAD), 'champ');
    expect(next.size).toBe(MAX_SQUAD);
    expect(next.has('champ')).toBe(true);
  });
});

describe('pickRandomIds', () => {
  const roster = Array.from({ length: 13 }, (_, i) => ({ id: `s${i}` }));

  it('returns the requested number of unique ids', () => {
    const picked = pickRandomIds(roster, 6);
    expect(picked.size).toBe(6);
  });

  it('never returns more than the roster holds', () => {
    expect(pickRandomIds(roster.slice(0, 3), 10).size).toBe(3);
  });

  it('is deterministic for a seeded rng', () => {
    const rng = () => 0.5;
    expect([...pickRandomIds(roster, 5, rng)]).toEqual([...pickRandomIds(roster, 5, rng)]);
  });
});

describe('isValidSquadSize', () => {
  it('accepts sizes within bounds only', () => {
    expect(isValidSquadSize(1)).toBe(false);
    expect(isValidSquadSize(2)).toBe(true);
    expect(isValidSquadSize(10)).toBe(true);
    expect(isValidSquadSize(11)).toBe(false);
  });
});
