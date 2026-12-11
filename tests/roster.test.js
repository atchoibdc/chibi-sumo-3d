import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SUMO_ROSTER } from '../src/roster.js';

const publicDir = path.resolve(__dirname, '../public');
const manifest = JSON.parse(fs.readFileSync(path.join(publicDir, 'models/manifest.json'), 'utf8'));

describe('SUMO_ROSTER', () => {
  it('has unique ids and names', () => {
    const idSet = new Set(SUMO_ROSTER.map((s) => s.id));
    const nameSet = new Set(SUMO_ROSTER.map((s) => s.name));
    expect(idSet.size).toBe(SUMO_ROSTER.length);
    expect(nameSet.size).toBe(SUMO_ROSTER.length);
  });

  it('has enough fighters for a full 10-wrestler brawl', () => {
    expect(SUMO_ROSTER.length).toBeGreaterThanOrEqual(10);
  });

  it.each(SUMO_ROSTER.map((s) => [s.id, s]))('%s has valid gameplay stats', (_id, s) => {
    expect(typeof s.name).toBe('string');
    expect(s.name.length).toBeGreaterThan(0);
    expect(Number.isInteger(s.mawashiColor)).toBe(true);
    for (const stat of ['mass', 'speed', 'aggression']) {
      expect(s[stat]).toBeGreaterThan(0.3);
      expect(s[stat]).toBeLessThan(2.5);
    }
  });

  it('only references portraits that exist on disk', () => {
    for (const s of SUMO_ROSTER.filter((r) => r.portraitUrl)) {
      const file = path.join(publicDir, s.portraitUrl.replace(/^\.\//, ''));
      expect(fs.existsSync(file), `${s.id} portrait ${s.portraitUrl}`).toBe(true);
    }
  });
});

describe('models manifest', () => {
  it('points every character at a .glb file that exists', () => {
    for (const c of manifest.characters) {
      const file = path.join(publicDir, c.url.replace(/^\.\//, ''));
      expect(fs.existsSync(file), `${c.id} -> ${c.url}`).toBe(true);
    }
  });

  it('has unique character ids and a valid default', () => {
    const ids = manifest.characters.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(manifest.defaultModelId);
  });

  it('links to roster entries that exist', () => {
    const rosterIds = new Set(SUMO_ROSTER.map((s) => s.id));
    for (const c of manifest.characters.filter((m) => m.rosterId)) {
      expect(rosterIds.has(c.rosterId), `${c.id} rosterId ${c.rosterId}`).toBe(true);
    }
  });
});
