// 4 Balanced Archetype Signature Moves + Hype Meter + Broadcast Drama Director
// Pure logic module (no WebGL/DOM dependencies) so it can be unit-tested cleanly.

export const SIGNATURE_MOVES = {
  heavy_slam: {
    id: 'heavy_slam',
    label: 'SEISMIC BELLY SLAM',
    shortLabel: 'Heavy Slam',
    icon: '💥',
    color: 0xff6b35,
    accentHex: '#ff6b35',
    windup: 0.42,
    duration: 0.56,
    triggerRange: 5.8,
    shockRadius: 4.8,
    shockForce: 15.5,
    hitstop: 0.085,
    shake: 1.05
  },
  tornado_lariat: {
    id: 'tornado_lariat',
    label: 'TORNADO LARIAT',
    shortLabel: 'Tornado Lariat',
    icon: '🌪️',
    color: 0x2ec4b6,
    accentHex: '#2ec4b6',
    windup: 0.34,
    duration: 0.88,
    triggerRange: 6.4,
    dashSpeed: 13.0,
    spinRate: 21.0,
    hitForce: 14.0,
    hitstop: 0.07,
    shake: 0.85
  },
  palm_barrage: {
    id: 'palm_barrage',
    label: 'TSUPPARI BARRAGE',
    shortLabel: 'Palm Barrage',
    icon: '✋',
    color: 0xffbe0b,
    accentHex: '#ffbe0b',
    windup: 0.30,
    duration: 0.82,
    triggerRange: 4.5,
    pulseInterval: 0.18,
    reach: 3.45,
    pulseForce: 9.6,
    hitstop: 0.045,
    shake: 0.55
  },
  counter_throw: {
    id: 'counter_throw',
    label: 'COUNTER THROW',
    shortLabel: 'Counter Throw',
    icon: '🌀',
    color: 0x3a86ff,
    accentHex: '#3a86ff',
    windup: 0.22,
    duration: 1.15,
    triggerRange: 5.2,
    redirectForce: 17.5,
    hitstop: 0.09,
    shake: 1.0
  }
};

export const SIGNATURE_IDS = Object.keys(SIGNATURE_MOVES);

export function getSignatureMove(signatureId) {
  return SIGNATURE_MOVES[signatureId] || SIGNATURE_MOVES.heavy_slam;
}

export function addHype(sumo, amount) {
  if (!sumo || !sumo.isAlive || sumo.isFalling) return false;
  if (sumo.signatureState && sumo.signatureState !== 'none') return false;
  const prev = sumo.hype || 0;
  const next = Math.min(100, Math.max(0, prev + amount));
  sumo.hype = next;
  return prev < 100 && next >= 100;
}

/**
 * Manages broadcast-style impact drama:
 * - Hitstop (brief freeze frames on heavy clashes / signature hits)
 * - Automatic slow-mo zoom on dramatic KO ring-outs and Final 2 showdowns
 * All timers tick in real wall-clock dt so slow-mo never stretches itself.
 */
export class BroadcastDirector {
  constructor() {
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.slowMoScale = 1.0;
    this.focusPos = null;
    this.finalTwoTriggered = false;
  }

  reset() {
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.slowMoScale = 1.0;
    this.focusPos = null;
    this.finalTwoTriggered = false;
  }

  triggerHitstop(durationSec = 0.06) {
    const clamped = Math.min(Math.max(durationSec, 0), 0.11);
    if (clamped > this.hitstopTimer) {
      this.hitstopTimer = clamped;
    }
  }

  triggerSlowMo(scale = 0.35, durationSec = 0.9, focusPos = null) {
    const clampedScale = Math.min(Math.max(scale, 0.2), 1.0);
    const clampedDur = Math.min(Math.max(durationSec, 0.15), 1.6);
    if (clampedDur > this.slowMoTimer || clampedScale < this.slowMoScale) {
      this.slowMoTimer = clampedDur;
      this.slowMoScale = clampedScale;
      if (focusPos) {
        this.focusPos = { x: focusPos.x, y: focusPos.y || 0.8, z: focusPos.z };
      }
    }
  }

  step(rawDt) {
    const dt = Math.max(0, rawDt);
    let hitstopActive = false;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      hitstopActive = true;
    }

    let simScale = 1.0;
    let slowMoActive = false;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
      if (this.slowMoTimer <= 0) {
        this.slowMoScale = 1.0;
        this.focusPos = null;
      } else {
        slowMoActive = true;
        // Smoothly ease back to 1.0x during the last 0.25s
        if (this.slowMoTimer < 0.25) {
          const t = 1 - this.slowMoTimer / 0.25;
          simScale = this.slowMoScale + (1.0 - this.slowMoScale) * t;
        } else {
          simScale = this.slowMoScale;
        }
      }
    }

    return {
      hitstopActive,
      slowMoActive,
      simScale: hitstopActive ? 0 : simScale,
      focusPos: slowMoActive ? this.focusPos : null
    };
  }
}
