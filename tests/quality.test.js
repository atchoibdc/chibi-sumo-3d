import { describe, it, expect } from 'vitest';
import { detectQualityTier, lowerTier, FpsGovernor } from '../src/quality.js';

describe('detectQualityTier', () => {
  it('picks high for a powerful desktop', () => {
    expect(detectQualityTier({ cores: 12, memory: 16, width: 1920 })).toBe('high');
  });

  it('picks medium for a modest desktop', () => {
    expect(detectQualityTier({ cores: 4, memory: 8, width: 1920 })).toBe('medium');
  });

  it('picks medium for a capable phone', () => {
    expect(detectQualityTier({ cores: 8, memory: 6, coarsePointer: true, width: 390 })).toBe('medium');
  });

  it('picks low for a weak phone', () => {
    expect(detectQualityTier({ cores: 4, memory: 2, coarsePointer: true, width: 360 })).toBe('low');
  });

  it('honours a ?quality= override', () => {
    expect(detectQualityTier({ search: '?quality=low', cores: 16, memory: 16 })).toBe('low');
  });

  it('ignores an unknown override and falls back to the stored choice', () => {
    expect(detectQualityTier({ search: '?quality=ultra', stored: 'medium' })).toBe('medium');
  });
});

describe('lowerTier', () => {
  it('steps down until low, then stops', () => {
    expect(lowerTier('high')).toBe('medium');
    expect(lowerTier('medium')).toBe('low');
    expect(lowerTier('low')).toBeNull();
  });
});

describe('FpsGovernor', () => {
  const run = (governor, fps, seconds) => {
    const dt = 1 / fps;
    for (let t = 0; t < seconds; t += dt) governor.tick(dt);
  };

  it('requests a downgrade after sustained low FPS', () => {
    let calls = 0;
    const g = new FpsGovernor({ onDowngrade: () => { calls += 1; } });
    run(g, 20, 10);
    expect(calls).toBeGreaterThan(0);
  });

  it('stays quiet at healthy FPS', () => {
    let calls = 0;
    const g = new FpsGovernor({ onDowngrade: () => { calls += 1; } });
    run(g, 60, 12);
    expect(calls).toBe(0);
  });

  it('ignores the warmup period and long stalls', () => {
    let calls = 0;
    const g = new FpsGovernor({ onDowngrade: () => { calls += 1; }, warmupSeconds: 4 });
    run(g, 10, 3.5); // still warming up
    g.tick(2); // tab-switch style stall is ignored
    expect(calls).toBe(0);
  });
});
