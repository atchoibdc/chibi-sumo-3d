import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../src/audio.js', () => ({
  sound: new Proxy({}, { get: () => () => {} })
}));

const { AIController } = await import('../src/ai.js');

function makeSumo(id, x, z, overrides = {}) {
  return {
    id,
    pos: new THREE.Vector3(x, 0, z),
    vel: new THREE.Vector3(),
    mass: 1,
    speed: 1,
    aggression: 1,
    facingAngle: 0,
    isAlive: true,
    isFalling: false,
    isDashing: false,
    isCharging: false,
    chargeAmount: 0,
    stunTimer: 0,
    ...overrides
  };
}

describe('AIController', () => {
  it('registers state for a sumo on first update', () => {
    const ai = new AIController({ currentRadius: 10 });
    const sumos = [makeSumo('a', 0, 0), makeSumo('b', 3, 0)];
    ai.update(sumos, 1 / 60);
    expect(ai.states.has('a')).toBe(true);
    expect(ai.states.has('b')).toBe(true);
  });

  it('steers a sumo near the rim back towards the centre', () => {
    const ai = new AIController({ currentRadius: 10 });
    const edge = makeSumo('edge', 9, 0, { facingAngle: Math.PI / 2 });
    const other = makeSumo('other', 0, 0);
    ai.update([edge, other], 1 / 60);
    expect(ai.states.get('edge').state).toBe('SEEK_CENTER');
    // Desired heading points back at the origin (negative x)
    const desired = ai.states.get('edge').desiredAngle;
    expect(Math.sin(desired)).toBeLessThan(0);
  });

  it('does not control stunned sumos', () => {
    const ai = new AIController({ currentRadius: 10 });
    const stunned = makeSumo('stunned', 2, 0, { stunTimer: 0.3 });
    const other = makeSumo('other', -2, 0);
    ai.update([stunned, other], 1 / 60);
    expect(stunned.vel.length()).toBe(0);
  });

  it('ignores eliminated or falling sumos', () => {
    const ai = new AIController({ currentRadius: 10 });
    const dead = makeSumo('dead', 1, 0, { isAlive: false });
    const falling = makeSumo('falling', 2, 0, { isFalling: true });
    const live = makeSumo('live', 0, 0);
    ai.update([dead, falling, live], 1 / 60);
    expect(ai.states.has('dead')).toBe(false);
    expect(ai.states.has('falling')).toBe(false);
  });

  it('prefers a target near the ring edge over a central one at similar range', () => {
    const ai = new AIController({ currentRadius: 10 });
    const self = makeSumo('self', 0, 0);
    const central = makeSumo('central', 3, 0);
    const edgy = makeSumo('edgy', 0, 7.5);
    // Scores differ by more than the random jitter (max 5), so this is deterministic
    for (let i = 0; i < 30; i++) {
      expect(ai.selectBestTarget(self, [self, central, edgy], 10)).toBe('edgy');
    }
  });

  it('never targets itself', () => {
    const ai = new AIController({ currentRadius: 10 });
    const self = makeSumo('self', 0, 0);
    const other = makeSumo('other', 4, 0);
    for (let i = 0; i < 20; i++) {
      expect(ai.selectBestTarget(self, [self, other], 10)).toBe('other');
    }
  });

  it('returns null when nobody else is alive', () => {
    const ai = new AIController({ currentRadius: 10 });
    const self = makeSumo('self', 0, 0);
    expect(ai.selectBestTarget(self, [self], 10)).toBeNull();
  });
});
