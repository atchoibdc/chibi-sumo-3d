import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../src/audio.js', () => ({
  sound: {
    playBellyBump: vi.fn(),
    playSuperDash: vi.fn(),
    playFall: vi.fn()
  }
}));

import { SUMO_ROSTER } from '../src/roster.js';
import {
  SIGNATURE_MOVES,
  SIGNATURE_IDS,
  getSignatureMove,
  addHype,
  BroadcastDirector
} from '../src/signatures.js';
import { AIController } from '../src/ai.js';
import { SumoPhysics } from '../src/physics.js';

function makeMockSumo(overrides = {}) {
  return {
    id: 'sumo_a',
    name: 'Test',
    signatureId: 'heavy_slam',
    radius: 1.05,
    mass: 1.0,
    speed: 1.0,
    aggression: 1.0,
    pos: new THREE.Vector3(0, 0, 0),
    vel: new THREE.Vector3(0, 0, 0),
    facingAngle: 0,
    isAlive: true,
    isFalling: false,
    isTeetering: false,
    isDashing: false,
    isCharging: false,
    isAttacking: false,
    isCountering: false,
    hype: 0,
    signatureState: 'none',
    signatureTimer: 0,
    signatureDuration: 0,
    signatureProgress: 0,
    stunTimer: 0,
    slapTimer: 0,
    chargeAmount: 0,
    dashTimer: 0,
    drawFace: vi.fn(),
    applySquash: vi.fn(),
    ...overrides
  };
}

describe('4 Archetype Signature Moves & Roster Mapping', () => {
  it('defines 4 distinct balanced archetypes', () => {
    expect(SIGNATURE_IDS).toEqual([
      'heavy_slam',
      'tornado_lariat',
      'palm_barrage',
      'counter_throw'
    ]);
    for (const id of SIGNATURE_IDS) {
      const m = getSignatureMove(id);
      expect(m.label).toBeTruthy();
      expect(m.windup).toBeGreaterThan(0);
      expect(m.duration).toBeGreaterThan(0);
    }
  });

  it('maps every roster fighter evenly across the 4 archetypes', () => {
    const counts = { heavy_slam: 0, tornado_lariat: 0, palm_barrage: 0, counter_throw: 0 };
    for (const fighter of SUMO_ROSTER) {
      expect(SIGNATURE_MOVES[fighter.signatureId]).toBeDefined();
      counts[fighter.signatureId] += 1;
    }
    expect(counts.heavy_slam).toBe(4);
    expect(counts.tornado_lariat).toBe(3);
    expect(counts.palm_barrage).toBe(3);
    expect(counts.counter_throw).toBe(3);
  });
});

describe('Hype Meter', () => {
  it('clamps hype to 0..100 and returns true only when crossing 100', () => {
    const s = makeMockSumo({ hype: 80 });
    expect(addHype(s, 10)).toBe(false);
    expect(s.hype).toBe(90);
    expect(addHype(s, 25)).toBe(true);
    expect(s.hype).toBe(100);
    expect(addHype(s, 15)).toBe(false);
    expect(s.hype).toBe(100);
  });

  it('does not build hype while falling or mid-signature', () => {
    const falling = makeMockSumo({ isFalling: true, hype: 20 });
    expect(addHype(falling, 50)).toBe(false);
    expect(falling.hype).toBe(20);

    const activeSig = makeMockSumo({ signatureState: 'active', hype: 0 });
    expect(addHype(activeSig, 50)).toBe(false);
    expect(activeSig.hype).toBe(0);
  });
});

describe('BroadcastDirector (Hitstop & Slow-Mo Zoom)', () => {
  it('freezes simScale during hitstop and recovers cleanly', () => {
    const dir = new BroadcastDirector();
    dir.triggerHitstop(0.08);

    const frame1 = dir.step(0.04);
    expect(frame1.hitstopActive).toBe(true);
    expect(frame1.simScale).toBe(0);

    const frame2 = dir.step(0.05);
    expect(frame2.hitstopActive).toBe(true);
    expect(frame2.simScale).toBe(0);

    const frame3 = dir.step(0.016);
    expect(frame3.hitstopActive).toBe(false);
    expect(frame3.simScale).toBe(1.0);
  });

  it('scales simScale during slow-mo, exposes focusPos, and eases back to 1.0', () => {
    const dir = new BroadcastDirector();
    dir.triggerSlowMo(0.35, 0.8, { x: 4, y: 1, z: -2 });

    const mid = dir.step(0.2);
    expect(mid.slowMoActive).toBe(true);
    expect(mid.simScale).toBeCloseTo(0.35, 2);
    expect(mid.focusPos).toEqual({ x: 4, y: 1, z: -2 });

    // Near end of slow-mo (< 0.25s remaining), eases toward 1.0
    const easing = dir.step(0.48);
    expect(easing.slowMoActive).toBe(true);
    expect(easing.simScale).toBeGreaterThan(0.35);
    expect(easing.simScale).toBeLessThan(1.0);

    const done = dir.step(0.2);
    expect(done.slowMoActive).toBe(false);
    expect(done.simScale).toBe(1.0);
    expect(done.focusPos).toBeNull();
  });
});

describe('Signature Combat Integration (AI + Physics)', () => {
  it('triggers Heavy Slam when hype is full and blasts nearby target outward', () => {
    const onStart = vi.fn();
    const onImpact = vi.fn();
    const ai = new AIController({ currentRadius: 15 }, {
      onSignatureStart: onStart,
      onSignatureImpact: onImpact
    });

    const attacker = makeMockSumo({ id: 'a', signatureId: 'heavy_slam', hype: 100, pos: new THREE.Vector3(0, 0, 0) });
    const victim = makeMockSumo({ id: 'b', speed: 0, pos: new THREE.Vector3(2.8, 0, 0) });

    ai.update([attacker, victim], 0.05);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(attacker.signatureState).toBe('windup');
    expect(attacker.hype).toBe(0);

    // Advance past windup (0.42s) into active slam landing (~48% of 0.56s)
    for (let i = 0; i < 16; i++) {
      ai.update([attacker, victim], 0.05);
    }
    expect(onImpact).toHaveBeenCalledTimes(1);
    expect(victim.vel.x).toBeGreaterThan(4.0);
    expect(victim.stunTimer).toBeGreaterThan(0);
  });

  it('Counter Throw parries incoming hit and launches attacker toward the ring rim', () => {
    const onHeavyImpact = vi.fn();
    const particles = { emitClashFX: vi.fn(), emitSignatureFX: vi.fn() };
    const physics = new SumoPhysics({ currentRadius: 15 }, particles, null, { onHeavyImpact });

    const defender = makeMockSumo({
      id: 'def',
      signatureId: 'counter_throw',
      isCountering: true,
      pos: new THREE.Vector3(0, 0, 0)
    });
    const attacker = makeMockSumo({
      id: 'atk',
      isDashing: true,
      pos: new THREE.Vector3(1.6, 0, 0),
      vel: new THREE.Vector3(-8, 0, 0)
    });

    physics.resolveCollision(defender, attacker);

    expect(defender.isCountering).toBe(false);
    expect(attacker.vel.x).toBeGreaterThan(10); // Launched radially outward (+X)!
    expect(attacker.stunTimer).toBeGreaterThan(0.4);
    expect(physics.lastAttackerMap.get('atk')).toBe('def');
    expect(particles.emitSignatureFX).toHaveBeenCalledTimes(1);
    expect(onHeavyImpact).toHaveBeenCalledTimes(1);
  });
});
