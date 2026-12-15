import * as THREE from 'three';
import { sound } from './audio.js';
import { getSignatureMove } from './signatures.js';

export class AIController {
  constructor(dohyo, options = {}) {
    this.dohyo = dohyo;
    this.onSignatureStart = options.onSignatureStart || null;
    this.onSignatureImpact = options.onSignatureImpact || null;
    // Map of sumo.id -> AI runtime state
    this.states = new Map();
  }

  registerSumo(sumo) {
    this.states.set(sumo.id, {
      state: 'DECIDING',
      targetId: null,
      stateTimer: Math.random() * 0.8,
      chargeBuild: 0,
      turnSpeed: 6.0 * sumo.speed,
      desiredAngle: sumo.facingAngle,
      circleDir: Math.random() > 0.5 ? 1 : -1,
      cooldown: 0.5 + Math.random() * 0.8,
      sigSlamFired: false,
      sigPulseTimer: 0
    });
  }

  update(sumos, dt) {
    const liveSumos = sumos.filter(s => s.isAlive && !s.isFalling);
    const ringR = this.dohyo.currentRadius;
    const isDuel = liveSumos.length === 2;

    liveSumos.forEach(sumo => {
      let ai = this.states.get(sumo.id);
      if (!ai) {
        this.registerSumo(sumo);
        ai = this.states.get(sumo.id);
      }

      if (sumo.stunTimer > 0) {
        sumo.isAttacking = false;
        if (sumo.signatureState && sumo.signatureState !== 'none') {
          this.clearSignatureState(sumo);
          ai.state = 'DECIDING';
        }
        return; // Stunned from clash
      }

      ai.stateTimer -= dt;
      if (ai.cooldown > 0) ai.cooldown -= dt;

      const distFromCenter = Math.sqrt(sumo.pos.x * sumo.pos.x + sumo.pos.z * sumo.pos.z);

      // CRITICAL EMERGENCY: If pushed near the rim, urgently seek ring center! (Tighter margin in 1v1 so fighters keep attacking!)
      const inSignature = ai.state === 'SIG_WINDUP' || ai.state === 'SIG_ACTIVE';
      const edgeSeekThreshold = isDuel ? ringR - 1.15 : ringR - 2.0;
      if (distFromCenter > edgeSeekThreshold && !sumo.isDashing && !inSignature) {
        ai.state = 'SEEK_CENTER';
      }

      // HYPE FULL TRIGGER: When Hype hits 100% and a target is in signature range, unleash archetype signature!
      if (
        !inSignature &&
        !sumo.isTeetering &&
        !sumo.isDashing &&
        (sumo.hype || 0) >= 100 &&
        liveSumos.length > 1
      ) {
        const move = getSignatureMove(sumo.signatureId);
        const sigTarget = liveSumos.find(s => s.id === ai.targetId) ||
          liveSumos.find(s => s.id !== sumo.id);
        if (sigTarget) {
          const sdx = sigTarget.pos.x - sumo.pos.x;
          const sdz = sigTarget.pos.z - sumo.pos.z;
          const sDist = Math.sqrt(sdx * sdx + sdz * sdz);
          if (sDist <= move.triggerRange) {
            ai.targetId = sigTarget.id;
            ai.desiredAngle = Math.atan2(sdx, sdz);
            ai.state = 'SIG_WINDUP';
            ai.stateTimer = move.windup;
            ai.sigSlamFired = false;
            ai.sigPulseTimer = 0;

            sumo.hype = 0;
            sumo.isCharging = false;
            sumo.isAttacking = false;
            sumo.signatureState = 'windup';
            sumo.signatureTimer = move.windup;
            sumo.signatureDuration = move.windup;
            sumo.signatureProgress = 0;
            sumo.isCountering = false;
            sumo.drawFace('charging');

            if (this.onSignatureStart) {
              this.onSignatureStart(sumo, move);
            }
          }
        }
      }

      // State Machine
      switch (ai.state) {
        case 'SEEK_CENTER': {
          sumo.isAttacking = false;
          // Steer directly towards (0, 0)
          const toCenter = new THREE.Vector2(-sumo.pos.x, -sumo.pos.z).normalize();
          ai.desiredAngle = Math.atan2(toCenter.x, toCenter.y);

          // Full power drive towards center
          const moveSpeed = 4.8 * sumo.speed;
          sumo.vel.x += Math.sin(sumo.facingAngle) * moveSpeed * dt * 8.0;
          sumo.vel.z += Math.cos(sumo.facingAngle) * moveSpeed * dt * 8.0;

          // If safe inside ring, resume normal tactics
          if (distFromCenter < ringR - 2.5) {
            ai.state = 'DECIDING';
            ai.stateTimer = 0.2;
          }
          break;
        }

        case 'DECIDING': {
          // Choose best target
          ai.targetId = this.selectBestTarget(sumo, liveSumos, ringR);
          if (!ai.targetId) {
            ai.state = 'WANDER';
            ai.stateTimer = 1.0;
            break;
          }

          // Decide whether to Charge Dash or Stalk & Push (more aggressive charges in 1v1!)
          const roll = Math.random();
          const chargeChance = isDuel ? 0.68 : 0.45;
          if (roll < chargeChance * sumo.aggression && ai.cooldown <= 0) {
            ai.state = 'CHARGE_WINDUP';
            ai.stateTimer = (isDuel ? 0.28 : 0.4) + Math.random() * (isDuel ? 0.25 : 0.45);
            ai.chargeBuild = 0;
            sumo.isCharging = true;
          } else {
            ai.state = 'STALK_TARGET';
            ai.stateTimer = (isDuel ? 0.65 : 1.0) + Math.random() * (isDuel ? 0.6 : 1.5);
          }
          break;
        }

        case 'STALK_TARGET': {
          const target = liveSumos.find(s => s.id === ai.targetId);
          if (!target || !target.isAlive || target.isFalling) {
            ai.state = 'DECIDING';
            break;
          }

          const dx = target.pos.x - sumo.pos.x;
          const dz = target.pos.z - sumo.pos.z;
          const distToTarget = Math.sqrt(dx * dx + dz * dz);

          // Desired angle: align so sumo pushes target toward the ring rim
          ai.desiredAngle = Math.atan2(dx, dz);

          // Move towards target with waddle velocity
          const moveSpeed = 3.8 * sumo.speed;
          sumo.vel.x += Math.sin(sumo.facingAngle) * moveSpeed * dt * 6.0;
          sumo.vel.z += Math.cos(sumo.facingAngle) * moveSpeed * dt * 6.0;

          // Engaging / shoving target when advancing into attack range
          sumo.isAttacking = distToTarget < 3.6;

          // In close quarters, transition to rapid push or charge
          if (distToTarget < (isDuel ? 2.8 : 2.2) && ai.cooldown <= 0 && Math.random() < (isDuel ? 0.55 : 0.3)) {
            ai.state = 'CHARGE_WINDUP';
            ai.stateTimer = (isDuel ? 0.25 : 0.35) + Math.random() * 0.25;
            ai.chargeBuild = 0;
            sumo.isCharging = true;
          }

          if (ai.stateTimer <= 0) {
            ai.state = 'DECIDING';
          }
          break;
        }

        case 'CHARGE_WINDUP': {
          sumo.isAttacking = false;
          const target = liveSumos.find(s => s.id === ai.targetId);
          if (target && target.isAlive) {
            const dx = target.pos.x - sumo.pos.x;
            const dz = target.pos.z - sumo.pos.z;
            ai.desiredAngle = Math.atan2(dx, dz);
          }

          // Build up charge power
          ai.chargeBuild += dt * 2.5;
          sumo.chargeAmount = Math.min(1.0, ai.chargeBuild);

          // Brake during windup
          sumo.vel.multiplyScalar(0.85);

          if (ai.stateTimer <= 0) {
            // UNLEASH SUPER DASH!
            sumo.isCharging = false;
            sumo.isDashing = true;
            sumo.dashTimer = 0.45;
            ai.cooldown = (isDuel ? 0.9 : 1.5) / sumo.aggression;

            const dashPower = (isDuel ? 10.5 : 8.5) + sumo.chargeAmount * (isDuel ? 8.5 : 7.5);
            const scaledDash = dashPower * (sumo.speed * 0.75 + 0.35);
            sumo.vel.x = Math.sin(sumo.facingAngle) * scaledDash;
            sumo.vel.z = Math.cos(sumo.facingAngle) * scaledDash;

            sound.playSuperDash();

            ai.state = 'RECOVER';
            ai.stateTimer = 0.6;
          }
          break;
        }

        case 'SIG_WINDUP': {
          const move = getSignatureMove(sumo.signatureId);
          const target = liveSumos.find(s => s.id === ai.targetId);
          if (target && target.isAlive) {
            ai.desiredAngle = Math.atan2(target.pos.x - sumo.pos.x, target.pos.z - sumo.pos.z);
          }

          sumo.vel.multiplyScalar(0.82);
          sumo.signatureTimer = Math.max(0, ai.stateTimer);
          sumo.signatureProgress = 1 - (sumo.signatureTimer / Math.max(0.01, move.windup));

          if (ai.stateTimer <= 0) {
            ai.state = 'SIG_ACTIVE';
            ai.stateTimer = move.duration;
            sumo.signatureState = 'active';
            sumo.signatureTimer = move.duration;
            sumo.signatureDuration = move.duration;
            sumo.signatureProgress = 0;
            sumo.isAttacking = true;
            sumo.isCountering = move.id === 'counter_throw';

            if (move.id === 'tornado_lariat') {
              sumo.isDashing = true;
              sumo.dashTimer = move.duration;
              sumo.vel.x = Math.sin(sumo.facingAngle) * move.dashSpeed;
              sumo.vel.z = Math.cos(sumo.facingAngle) * move.dashSpeed;
              sound.playSuperDash();
            } else if (move.id === 'heavy_slam') {
              // Short forward hop toward opponent before belly slam!
              sumo.vel.x = Math.sin(sumo.facingAngle) * 5.2;
              sumo.vel.z = Math.cos(sumo.facingAngle) * 5.2;
              sound.playSuperDash();
            } else if (move.id === 'palm_barrage') {
              sumo.slapTimer = move.duration;
              sound.playSuperDash();
            } else if (move.id === 'counter_throw') {
              sumo.vel.multiplyScalar(0.3);
            }
          }
          break;
        }

        case 'SIG_ACTIVE': {
          const move = getSignatureMove(sumo.signatureId);
          const target = liveSumos.find(s => s.id === ai.targetId);
          if (target && target.isAlive && move.id !== 'tornado_lariat') {
            ai.desiredAngle = Math.atan2(target.pos.x - sumo.pos.x, target.pos.z - sumo.pos.z);
          }

          sumo.signatureTimer = Math.max(0, ai.stateTimer);
          sumo.signatureProgress = 1 - (sumo.signatureTimer / Math.max(0.01, move.duration));

          if (move.id === 'heavy_slam') {
            // Seismic Belly Slam detonates at 48% progress on landing!
            if (!ai.sigSlamFired && sumo.signatureProgress >= 0.48) {
              ai.sigSlamFired = true;
              sumo.vel.multiplyScalar(0.2);
              sumo.applySquash(1.38, 0.58, 1.38);
              sound.playBellyBump(2.4);

              let hitCount = 0;
              liveSumos.forEach(other => {
                if (other.id === sumo.id) return;
                const dx = other.pos.x - sumo.pos.x;
                const dz = other.pos.z - sumo.pos.z;
                const dist = Math.sqrt(dx * dx + dz * dz);
                if (dist < move.shockRadius && dist > 0.001) {
                  const falloff = 1.0 - (dist / move.shockRadius) * 0.45;
                  const push = (move.shockForce * falloff) / Math.max(0.7, other.mass);
                  other.vel.x += (dx / dist) * push;
                  other.vel.z += (dz / dist) * push;
                  other.stunTimer = 0.48;
                  other.drawFace('shocked');
                  other.applySquash(1.28, 0.7, 1.28);
                  hitCount += 1;
                }
              });

              if (this.onSignatureImpact) {
                this.onSignatureImpact({
                  sumo,
                  move,
                  pos: sumo.pos,
                  hitCount
                });
              }
            }
          } else if (move.id === 'tornado_lariat') {
            // Keep steering slightly toward target during spinning rush
            if (target && target.isAlive) {
              const dx = target.pos.x - sumo.pos.x;
              const dz = target.pos.z - sumo.pos.z;
              const dist = Math.max(0.001, Math.sqrt(dx * dx + dz * dz));
              sumo.vel.x += (dx / dist) * 14.0 * dt;
              sumo.vel.z += (dz / dist) * 14.0 * dt;
            }
          } else if (move.id === 'palm_barrage') {
            // Advance steadily & fire rapid open-palm tsuppari shock-pulses
            sumo.vel.x += Math.sin(sumo.facingAngle) * 7.5 * dt;
            sumo.vel.z += Math.cos(sumo.facingAngle) * 7.5 * dt;
            sumo.slapTimer = Math.max(sumo.slapTimer, 0.2);

            ai.sigPulseTimer -= dt;
            if (ai.sigPulseTimer <= 0) {
              ai.sigPulseTimer = move.pulseInterval;
              const fx = Math.sin(sumo.facingAngle);
              const fz = Math.cos(sumo.facingAngle);
              let hitCount = 0;

              liveSumos.forEach(other => {
                if (other.id === sumo.id) return;
                const dx = other.pos.x - sumo.pos.x;
                const dz = other.pos.z - sumo.pos.z;
                const dist = Math.sqrt(dx * dx + dz * dz);
                if (dist < move.reach && dist > 0.001) {
                  const dot = (dx * fx + dz * fz) / dist;
                  if (dot > 0.32) {
                    const push = move.pulseForce / Math.max(0.75, other.mass);
                    other.vel.x += fx * push;
                    other.vel.z += fz * push;
                    other.stunTimer = 0.24;
                    other.drawFace('shocked');
                    other.applySquash(1.22, 0.78, 1.22);
                    hitCount += 1;
                  }
                }
              });

              if (hitCount > 0) {
                sound.playBellyBump(1.45);
                if (this.onSignatureImpact) {
                  this.onSignatureImpact({
                    sumo,
                    move,
                    pos: new THREE.Vector3(
                      sumo.pos.x + fx * 1.35,
                      sumo.pos.y + 0.6,
                      sumo.pos.z + fz * 1.35
                    ),
                    hitCount
                  });
                }
              }
            }
          } else if (move.id === 'counter_throw') {
            // Hold braced stance waiting for parry (or exit early if physics already triggered counter)
            sumo.vel.multiplyScalar(0.84);
            if (!sumo.isCountering) {
              ai.stateTimer = 0;
            }
          }

          if (ai.stateTimer <= 0) {
            this.clearSignatureState(sumo);
            ai.cooldown = 1.1;
            ai.state = 'RECOVER';
            ai.stateTimer = 0.42;
          }
          break;
        }

        case 'RECOVER': {
          sumo.isAttacking = sumo.isDashing;
          if (ai.stateTimer <= 0) {
            ai.state = 'DECIDING';
          }
          break;
        }

        default: {
          sumo.isAttacking = false;
          ai.state = 'DECIDING';
          break;
        }
      }

      // Smoothly rotate facing angle toward desired angle
      let angleDiff = ai.desiredAngle - sumo.facingAngle;
      // Normalize between -PI and PI
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      sumo.facingAngle += angleDiff * Math.min(1.0, ai.turnSpeed * dt);
    });
  }

  clearSignatureState(sumo) {
    sumo.signatureState = 'none';
    sumo.signatureTimer = 0;
    sumo.signatureDuration = 0;
    sumo.signatureProgress = 0;
    sumo.isCountering = false;
    sumo.isAttacking = false;
  }

  // Tactical target scoring: prioritize sumos close to the edge or nearest
  selectBestTarget(self, liveSumos, ringR) {
    let bestTarget = null;
    let highestScore = -Infinity;

    liveSumos.forEach(other => {
      if (other.id === self.id) return;

      const dx = other.pos.x - self.pos.x;
      const dz = other.pos.z - self.pos.z;
      const dist = Math.sqrt(dx * dx + dz * dz);

      const otherDistCenter = Math.sqrt(other.pos.x * other.pos.x + other.pos.z * other.pos.z);
      // Edge vulnerability score: sumos close to ring boundary are prime targets!
      const edgeVulnerability = (otherDistCenter / ringR) * 25.0;

      // Distance penalty: closer opponents are easier to engage
      const proximityScore = 30.0 / (dist + 0.5);

      // Mass advantage bonus
      const massScore = (self.mass / other.mass) * 8.0;

      const totalScore = proximityScore + edgeVulnerability + massScore + (Math.random() * 5);

      if (totalScore > highestScore) {
        highestScore = totalScore;
        bestTarget = other.id;
      }
    });

    return bestTarget;
  }
}
