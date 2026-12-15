import * as THREE from 'three';
import { sound } from './audio.js';
import { addHype, getSignatureMove } from './signatures.js';

export class SumoPhysics {
  constructor(dohyo, particles, onEliminationCallback, options = {}) {
    this.dohyo = dohyo;
    this.particles = particles;
    this.onEliminationCallback = onEliminationCallback;
    this.onHeavyImpact = options.onHeavyImpact || null;

    // Last attacker mapping for kill credit
    this.lastAttackerMap = new Map();
  }

  update(sumos, dt) {
    const liveSumos = sumos.filter(s => s.isAlive && !s.isFalling);
    const isDuel = liveSumos.length === 2;

    // 1. Sumo vs Sumo Collision Resolution (1v1 duel boosts knockback & hype for crisp finishes!)
    for (let i = 0; i < liveSumos.length; i++) {
      for (let j = i + 1; j < liveSumos.length; j++) {
        this.resolveCollision(liveSumos[i], liveSumos[j], isDuel);
      }
    }

    // 2. Movement, Ring Boundary, & Teeter/Fall Checks
    const fallenThisTick = [];
    const ringR = this.dohyo.currentRadius;
    const teeterMargin = isDuel ? 0.85 : 1.2;
    const fallMargin = isDuel ? 0.55 : 0.85;

    for (let i = 0; i < sumos.length; i++) {
      const sumo = sumos[i];
      if (!sumo.isAlive) continue;

      if (!sumo.isFalling) {
        // Integrate horizontal velocity
        sumo.pos.x += sumo.vel.x * dt;
        sumo.pos.z += sumo.vel.z * dt;

        // Ground friction & damping
        const friction = sumo.isDashing ? 0.96 : (isDuel ? 0.92 : 0.90);
        sumo.vel.x *= Math.pow(friction, dt * 60);
        sumo.vel.z *= Math.pow(friction, dt * 60);

        // Ring Boundary Check
        const distFromCenter = Math.sqrt(sumo.pos.x * sumo.pos.x + sumo.pos.z * sumo.pos.z);

        // Check if teetering on the edge (danger zone)
        if (distFromCenter > ringR - teeterMargin && distFromCenter <= ringR + fallMargin) {
          sumo.isTeetering = true;
          // Surviving edge danger builds comeback Hype!
          addHype(sumo, (isDuel ? 24 : 16) * dt);
          // Apply teeter drag and inward balancing effort (gentler in 1v1 so knockouts finish decisively)
          sumo.vel.multiplyScalar(isDuel ? 0.96 : 0.92);
          if (distFromCenter > 0.001) {
            const pull = isDuel ? 2.0 : 4.0;
            sumo.vel.x -= (sumo.pos.x / distFromCenter) * pull * dt;
            sumo.vel.z -= (sumo.pos.z / distFromCenter) * pull * dt;
          }
        } else if (distFromCenter <= ringR - teeterMargin) {
          sumo.isTeetering = false;
        }

        // Collect sumos pushed completely off the ring this tick
        if (distFromCenter > ringR + fallMargin) {
          fallenThisTick.push({ sumo, distFromCenter });
        }
      }
    }

    // NO-DRAW TIE-BREAKER: If all remaining live sumos (2+) crossed the rim on the same tick,
    // spare the one closest to the center so 1 fighter ALWAYS wins!
    if (liveSumos.length >= 2 && fallenThisTick.length >= liveSumos.length) {
      fallenThisTick.sort((a, b) => b.distFromCenter - a.distFromCenter);
      const spared = fallenThisTick.pop();
      if (spared) {
        const s = spared.sumo;
        const d = Math.max(0.001, spared.distFromCenter);
        const safeR = Math.max(0.5, ringR - 0.35);
        s.pos.x = (s.pos.x / d) * safeR;
        s.pos.z = (s.pos.z / d) * safeR;
        s.vel.set(0, 0, 0);
        s.isTeetering = false;
      }
    }

    for (let i = 0; i < fallenThisTick.length; i++) {
      this.triggerFall(fallenThisTick[i].sumo);
    }
  }

  resolveCollision(s1, s2, isDuel = false) {
    const dx = s2.pos.x - s1.pos.x;
    const dz = s2.pos.z - s1.pos.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const minDist = s1.radius + s2.radius;

    if (dist < minDist && dist > 0.001) {
      // Normal vector from s1 to s2
      const nx = dx / dist;
      const nz = dz / dist;

      // Overlap separation
      const overlap = minDist - dist;
      const totalMass = s1.mass + s2.mass;
      const m1Ratio = s2.mass / totalMass;
      const m2Ratio = s1.mass / totalMass;

      s1.pos.x -= nx * overlap * m1Ratio;
      s1.pos.z -= nz * overlap * m1Ratio;
      s2.pos.x += nx * overlap * m2Ratio;
      s2.pos.z += nz * overlap * m2Ratio;

      // Relative velocity along collision normal
      const kx = s1.vel.x - s2.vel.x;
      const kz = s1.vel.z - s2.vel.z;
      const relVel = kx * nx + kz * nz;

      // Only resolve if moving towards each other
      if (relVel > 0) {
        const contactPos = new THREE.Vector3(s1.pos.x + nx * s1.radius, 0.5, s1.pos.z + nz * s1.radius);

        // COUNTER THROW PARRY CHECK: If either fighter is in Counter Throw stance, redirect the attacker toward the rim!
        if (s1.isCountering !== s2.isCountering) {
          const defender = s1.isCountering ? s1 : s2;
          const attacker = s1.isCountering ? s2 : s1;
          const move = getSignatureMove(defender.signatureId);

          defender.isCountering = false;
          defender.vel.multiplyScalar(0.25);
          defender.applySquash(1.22, 0.84, 1.22);

          // Launch attacker radially outward toward the nearest ring edge!
          const rimLen = Math.sqrt(attacker.pos.x * attacker.pos.x + attacker.pos.z * attacker.pos.z);
          const outX = rimLen > 0.2 ? attacker.pos.x / rimLen : (defender === s1 ? nx : -nx);
          const outZ = rimLen > 0.2 ? attacker.pos.z / rimLen : (defender === s1 ? nz : -nz);
          const throwSpeed = move.redirectForce / Math.max(0.75, attacker.mass);

          attacker.vel.x = outX * throwSpeed;
          attacker.vel.z = outZ * throwSpeed;
          attacker.stunTimer = 0.58;
          attacker.drawFace('shocked');
          attacker.applySquash(1.32, 0.65, 1.32);
          this.lastAttackerMap.set(attacker.id, defender.id);

          sound.playBellyBump(2.3);
          if (this.particles.emitSignatureFX) {
            this.particles.emitSignatureFX(contactPos, move.color, 'counter_throw');
          } else {
            this.particles.emitClashFX(contactPos, 2.2);
          }
          if (this.onHeavyImpact) {
            this.onHeavyImpact({
              intensity: 2.3,
              hitstop: move.hitstop,
              shake: move.shake,
              pos: contactPos
            });
          }
          return;
        }

        // Base impulse with elasticity (boosted in 1v1 duels so final showdowns finish fast!)
        const restitution = isDuel ? 0.95 : 0.75;
        let impulse = (1 + restitution) * relVel / (1 / s1.mass + 1 / s2.mass);
        if (isDuel) impulse *= 1.32;

        // Power boost if someone was charging / dashing or spinning in Tornado Lariat
        let force1 = 1.0;
        let force2 = 1.0;
        let tornadoHit = false;

        if (s1.isDashing) {
          const isTornado = s1.signatureState === 'active' && s1.signatureId === 'tornado_lariat';
          impulse *= isTornado ? 1.95 : 1.6;
          force2 *= isTornado ? 2.15 : 1.8;
          if (isTornado) tornadoHit = true;
          this.lastAttackerMap.set(s2.id, s1.id);
          s2.stunTimer = isTornado ? 0.48 : 0.35;
          s2.drawFace('shocked');
        }
        if (s2.isDashing) {
          const isTornado = s2.signatureState === 'active' && s2.signatureId === 'tornado_lariat';
          impulse *= isTornado ? 1.95 : 1.6;
          force1 *= isTornado ? 2.15 : 1.8;
          if (isTornado) tornadoHit = true;
          this.lastAttackerMap.set(s1.id, s2.id);
          s1.stunTimer = isTornado ? 0.48 : 0.35;
          s1.drawFace('shocked');
        }

        // Always track last contact attacker for KO credit when shoving
        if (force2 > force1) this.lastAttackerMap.set(s2.id, s1.id);
        else if (force1 > force2) this.lastAttackerMap.set(s1.id, s2.id);

        // Apply impulse
        s1.vel.x -= (impulse / s1.mass) * nx * force1;
        s1.vel.z -= (impulse / s1.mass) * nz * force1;
        s2.vel.x += (impulse / s2.mass) * nx * force2;
        s2.vel.z += (impulse / s2.mass) * nz * force2;

        // Comedic Harite / Oshi-Zumo Open-Palm Pushing Shoves
        s1.slapTimer = 0.48;
        s2.slapTimer = 0.48;

        // Squash-and-stretch belly bounce
        const intensity = Math.min(Math.abs(impulse) / 10.0 + 0.5, 2.5);
        s1.applySquash(1.2 + intensity * 0.1, 0.75 - intensity * 0.08, 1.2 + intensity * 0.1);
        s2.applySquash(1.2 + intensity * 0.1, 0.75 - intensity * 0.08, 1.2 + intensity * 0.1);

        // Build Hype from clashes (accelerated in 1v1 so signature finishers happen fast!)
        const baseHype = (8 + intensity * 7.5) * (isDuel ? 1.5 : 1.0);
        addHype(s1, baseHype + (force1 > force2 ? 4 : 0));
        addHype(s2, baseHype + (force2 > force1 ? 4 : 0));

        // Sound & Clash Juice
        sound.playBellyBump(intensity);
        this.particles.emitClashFX(contactPos, intensity);

        // Broadcast Hitstop & Impact-Scaled Camera Shake on heavy hits!
        if (this.onHeavyImpact && (intensity >= 1.35 || tornadoHit)) {
          this.onHeavyImpact({
            intensity,
            hitstop: tornadoHit ? 0.07 : (intensity >= 1.75 ? 0.06 : 0.035),
            shake: Math.min(1.15, (intensity - 0.85) * 0.55 + (tornadoHit ? 0.35 : 0)),
            pos: contactPos
          });
        }
      }
    }
  }

  triggerFall(sumo) {
    if (sumo.isFalling) return;
    sumo.isFalling = true;
    sumo.isTeetering = false;
    sumo.drawFace('falling');

    // Give a little outward push as they tumble
    const outwardDir = new THREE.Vector3(sumo.pos.x, 0, sumo.pos.z).normalize();
    sumo.vel.x = outwardDir.x * 3.5;
    sumo.vel.z = outwardDir.z * 3.5;
    sumo.vel.y = 1.8; // Little comedic hop before the plunge

    // Fall sound effect
    sound.playFall();

    // Check who pushed them
    const killerId = this.lastAttackerMap.get(sumo.id);

    // Call elimination callback
    if (this.onEliminationCallback) {
      this.onEliminationCallback(sumo, killerId);
    }
  }
}
