import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../src/audio.js', () => ({
  sound: new Proxy({}, { get: () => () => {} })
}));

const { SumoPhysics } = await import('../src/physics.js');

function makeSumo(id, x, z, overrides = {}) {
  return {
    id,
    pos: new THREE.Vector3(x, 0, z),
    vel: new THREE.Vector3(),
    radius: 1,
    mass: 1,
    isAlive: true,
    isFalling: false,
    isTeetering: false,
    isDashing: false,
    stunTimer: 0,
    slapTimer: 0,
    drawFace: vi.fn(),
    applySquash: vi.fn(),
    ...overrides
  };
}

function makePhysics(radius = 10) {
  const dohyo = { currentRadius: radius };
  const particles = { emitClashFX: vi.fn() };
  const onEliminated = vi.fn();
  return { physics: new SumoPhysics(dohyo, particles, onEliminated), particles, onEliminated };
}

describe('SumoPhysics', () => {
  it('separates overlapping sumos', () => {
    const { physics } = makePhysics();
    const a = makeSumo('a', -0.5, 0);
    const b = makeSumo('b', 0.5, 0);
    physics.update([a, b], 1 / 60);
    const dist = a.pos.distanceTo(b.pos);
    expect(dist).toBeGreaterThanOrEqual(a.radius + b.radius - 1e-6);
  });

  it('gives the lighter sumo more displacement than the heavier one', () => {
    const { physics } = makePhysics();
    const heavy = makeSumo('heavy', -0.5, 0, { mass: 3 });
    const light = makeSumo('light', 0.5, 0, { mass: 1 });
    physics.update([heavy, light], 1 / 60);
    expect(Math.abs(light.pos.x - 0.5)).toBeGreaterThan(Math.abs(heavy.pos.x + 0.5));
  });

  it('credits the dasher with the knockout when the victim leaves the ring', () => {
    const { physics, onEliminated } = makePhysics(10);
    const attacker = makeSumo('attacker', 0, 0, { isDashing: true });
    const victim = makeSumo('victim', 1.9, 0);
    // Moving towards each other so the clash resolves and credits the attacker
    attacker.vel.set(5, 0, 0);
    physics.update([attacker, victim], 1 / 60);
    expect(physics.lastAttackerMap.get('victim')).toBe('attacker');

    victim.pos.set(12, 0, 0); // pushed beyond ring radius + margin
    physics.update([attacker, victim], 1 / 60);
    expect(onEliminated).toHaveBeenCalledTimes(1);
    expect(onEliminated).toHaveBeenCalledWith(victim, 'attacker');
    expect(victim.isFalling).toBe(true);
  });

  it('does not eliminate a sumo that is inside the ring', () => {
    const { physics, onEliminated } = makePhysics(10);
    const s = makeSumo('s', 3, 3);
    physics.update([s], 1 / 60);
    expect(onEliminated).not.toHaveBeenCalled();
    expect(s.isFalling).toBe(false);
  });

  it('flags teetering near the rim and nudges the sumo back inwards', () => {
    const { physics } = makePhysics(10);
    const s = makeSumo('s', 9.5, 0);
    physics.update([s], 1 / 60);
    expect(s.isTeetering).toBe(true);
    expect(s.vel.x).toBeLessThan(0);
  });

  it('only triggers the elimination callback once per fall', () => {
    const { physics, onEliminated } = makePhysics(10);
    const s = makeSumo('s', 15, 0);
    physics.update([s], 1 / 60);
    physics.update([s], 1 / 60);
    expect(onEliminated).toHaveBeenCalledTimes(1);
  });

  it('prevents simultaneous double ring-out draws by sparing the fighter closest to center', () => {
    const { physics, onEliminated } = makePhysics(5);
    const closer = makeSumo('closer', 6.1, 0);
    const farther = makeSumo('farther', -7.2, 0);

    physics.update([closer, farther], 1 / 60);

    expect(onEliminated).toHaveBeenCalledTimes(1);
    expect(onEliminated).toHaveBeenCalledWith(farther, undefined);
    expect(farther.isFalling).toBe(true);
    expect(closer.isFalling).toBe(false);
    expect(closer.pos.length()).toBeLessThan(5);
  });
});
