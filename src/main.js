import * as THREE from 'three';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/600.css';
import '@fontsource/outfit/700.css';
import '@fontsource/outfit/800.css';
import '@fontsource/outfit/900.css';
import '@fontsource/yuji-boku/400.css';
import './style.css';
import { sound } from './audio.js';
import { ParticleSystem } from './particles.js';
import { Dohyo } from './dohyo.js';
import { ChibiSumo } from './chibi.js';
import { SumoPhysics } from './physics.js';
import { AIController } from './ai.js';
import { SpectatorCamera } from './camera.js';
import { UIManager } from './ui.js';
import { LandingManager } from './landing.js';
import { SUMO_ROSTER } from './roster.js';
import { SumoModelLoader } from './modelLoader.js';
import { isWebGLAvailable, showFatalScreen, hideFatalScreen, installGlobalErrorHandlers } from './errors.js';
import { QUALITY_TIERS, FpsGovernor, detectQualityFromEnvironment, lowerTier } from './quality.js';
import { BroadcastDirector, addHype } from './signatures.js';

class GameApp {
  constructor() {
    this.container = document.getElementById('game-canvas-container');
    this.simSpeed = 1.0;
    this.activeRoster = SUMO_ROSTER.slice(0, 10); // Default 10 fighters
    this.championId = 'sumo_ross';
    this.sumos = [];
    this.winnerSumo = null;
    this.winnerProjVec = new THREE.Vector3();
    this.matchActive = false;
    this.matchStartTime = 0;
    this.matchDuration = 0;

    this.contextLost = false;
    this.quality = QUALITY_TIERS[detectQualityFromEnvironment()];
    this.fpsGovernor = new FpsGovernor({
      onDowngrade: (fps) => this.downgradeQuality(fps)
    });

    this.initThree();
    this.initGameSystems();
    this.applyQuality(this.quality.name);
    this.setupEventListeners();

    // Start with Landing Page visible over scenic 3D blue-sky Sakura arena with showcase wrestlers
    this.spawnShowcaseSumos();
    this.spectatorCam.setMode('orbit');
    this.landing.show();
    window.__sumoApp = this;

    this.timer = new THREE.Timer();
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  initThree() {
    // 1. Vibrant Blue-Sky Scene & Soft Horizon Aerial Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x5ec8ff);
    this.scene.fog = new THREE.FogExp2(0xd4f1ff, 0.0036);

    // 2. Camera (extended far plane so sky dome, islets & clouds never clip)
    this.camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.1,
      500
    );
    this.camera.position.set(0, 18, 24);

    // 3. WebGL Renderer with sRGB output & soft shadows
    this.renderer = new THREE.WebGLRenderer({
      antialias: this.quality.antialias,
      alpha: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.quality.pixelRatioCap));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.container.appendChild(this.renderer.domElement);

    // 4. Procedural Vivid Blue Sky Dome & Sun Disc
    this.createSkyDome();

    // 5. Crisp Sunlit Daylight Rig (Sky Hemisphere + Warm Sun + Azure Rim)
    const hemiLight = new THREE.HemisphereLight(0x9be4ff, 0xf3c68f, 1.05);
    this.scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfff8e8, 1.75);
    this.dirLight = dirLight;
    dirLight.position.set(20, 32, 18);
    dirLight.castShadow = this.quality.shadows;
    dirLight.shadow.mapSize.width = this.quality.shadowMapSize;
    dirLight.shadow.mapSize.height = this.quality.shadowMapSize;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 90;
    const d = 22;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.0004;
    dirLight.shadow.normalBias = 0.02;
    this.scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x66d9ff, 0.65);
    rimLight.position.set(-18, 14, -16);
    this.scene.add(rimLight);
  }

  createSkyDome() {
    const skyGeo = new THREE.SphereGeometry(240, 32, 24);
    const sunDir = new THREE.Vector3(20, 26, -30).normalize();

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenithColor: { value: new THREE.Color(0x1464d8) },
        uMidSkyColor: { value: new THREE.Color(0x4cc3ff) },
        uHorizonColor: { value: new THREE.Color(0xe2f6ff) },
        uNadirColor: { value: new THREE.Color(0xb6e3ff) },
        uSunColor: { value: new THREE.Color(0xfff6d6) },
        uSunDir: { value: sunDir }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPosition.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenithColor;
        uniform vec3 uMidSkyColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uNadirColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = dir.y;

          // Smooth multi-stop blue sky gradient
          vec3 col;
          if (h >= 0.0) {
            float t1 = smoothstep(0.0, 0.34, h);
            float t2 = smoothstep(0.28, 0.92, h);
            col = mix(uHorizonColor, uMidSkyColor, t1);
            col = mix(col, uZenithColor, t2);
          } else {
            col = mix(uHorizonColor, uNadirColor, smoothstep(0.0, -0.35, h));
          }

          // Warm solar halo & crisp sun disc
          float sunAmt = max(dot(dir, uSunDir), 0.0);
          col += uSunColor * pow(sunAmt, 10.0) * 0.24;
          col = mix(col, uSunColor, smoothstep(0.9965, 0.9988, sunAmt));

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });

    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(skyDome);
  }

  initGameSystems() {
    this.particles = new ParticleSystem(this.scene);
    this.dohyo = new Dohyo(this.scene, this.particles);
    this.spectatorCam = new SpectatorCamera(this.camera, this.renderer.domElement);
    this.director = new BroadcastDirector();

    this.ai = new AIController(this.dohyo, {
      onSignatureStart: (sumo, move) => {
        this.ui.showSignatureCallout(sumo.name, move);
      },
      onSignatureImpact: ({ move, pos }) => {
        this.particles.emitSignatureFX(pos, move.color, move.id);
      }
    });

    this.physics = new SumoPhysics(
      this.dohyo,
      this.particles,
      (fallenSumo, killerId) => this.onSumoEliminated(fallenSumo, killerId)
    );

    this.ui = new UIManager({
      onRestart: () => this.startNewMatch(),
      onOpenLanding: () => {
        this.matchActive = false;
        this.spawnShowcaseSumos();
        this.landing.show();
        this.spectatorCam.setMode('orbit');
      },
      onSpeedChange: (speed) => { this.simSpeed = speed; },
      onCameraModeChange: (mode) => { this.spectatorCam.setMode(mode); },
      onToggleMute: () => sound.toggleMute(),
      isMuted: () => sound.isMuted,
      onSelectSumo: (sumo) => {
        this.spectatorCam.setMode('follow', sumo);
      }
    });

    this.landing = new LandingManager({
      onStartMatch: (selectedWrestlers, championId) => {
        this.activeRoster = selectedWrestlers;
        this.championId = championId;
        this.startNewMatch();
      }
    });

    // Load Unity-exported character .glb manifest (e.g., 01_yokozuna.glb + future 02, 03... slots)
    this.modelLoader = SumoModelLoader;
    this.setLoadingProgress(0, 1, 'Summoning the wrestlers…');
    const loadingGuard = setTimeout(() => this.finishLoading(), 25000);
    SumoModelLoader.loadCharacterModels((done, total) => {
      this.setLoadingProgress(done, total, `Summoning the wrestlers… ${done}/${total}`);
    }).then(loaded => {
      if (loaded) {
        if (this.matchActive) {
          this.startNewMatch();
        } else {
          this.spawnShowcaseSumos();
        }
      }
    }).catch(err => {
      // Procedural chibi fighters are used when no model could be loaded
      console.warn('[models] Falling back to procedural fighters', err);
    }).finally(() => {
      clearTimeout(loadingGuard);
      this.finishLoading();
    });
  }

  setLoadingProgress(done, total, text) {
    const fill = document.getElementById('loading-bar-fill');
    const bar = document.querySelector('#loading-screen .loading-bar');
    const label = document.getElementById('loading-text');
    const pct = total > 0 ? Math.max(6, Math.round((done / total) * 100)) : 6;
    if (fill) fill.style.width = `${pct}%`;
    if (bar) bar.setAttribute('aria-valuenow', String(pct));
    if (label && text) label.textContent = text;
  }

  finishLoading() {
    const screen = document.getElementById('loading-screen');
    if (screen) screen.classList.add('done');
  }

  // Applies a graphics tier: pixel ratio, shadows and particle density
  applyQuality(name) {
    const tier = QUALITY_TIERS[name] || QUALITY_TIERS.medium;
    this.quality = tier;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, tier.pixelRatioCap));
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    const shadowsChanged = this.renderer.shadowMap.enabled !== tier.shadows;
    this.renderer.shadowMap.enabled = tier.shadows;
    this.dirLight.castShadow = tier.shadows;
    if (this.dirLight.shadow.mapSize.x !== tier.shadowMapSize) {
      this.dirLight.shadow.mapSize.set(tier.shadowMapSize, tier.shadowMapSize);
      if (this.dirLight.shadow.map) {
        this.dirLight.shadow.map.dispose();
        this.dirLight.shadow.map = null;
      }
    }
    if (shadowsChanged) {
      this.scene.traverse(obj => {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(m => { if (m) m.needsUpdate = true; });
      });
    }
    if (this.particles) this.particles.density = tier.particleDensity;
  }

  downgradeQuality(fps) {
    const next = lowerTier(this.quality.name);
    if (!next) return;
    console.info(`[quality] ${fps.toFixed(0)} FPS on "${this.quality.name}"; switching to "${next}"`);
    this.applyQuality(next);
    this.fpsGovernor.reset();
  }

  setupEventListeners() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.quality.pixelRatioCap));
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Mobile browsers drop the WebGL context when the tab is backgrounded: pause and recover
    const canvas = this.renderer.domElement;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      showFatalScreen({
        title: 'Graphics paused',
        message: 'The browser paused the 3D graphics. Trying to restore them… if nothing happens, reload the game.'
      });
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.fpsGovernor.reset();
      hideFatalScreen();
    });

    // Sound unlock on first user pointer click
    const unlockAudio = () => {
      sound.ensureContext();
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
  }

  clearSumos() {
    this.sumos.forEach(s => {
      this.scene.remove(s.root);
    });
    this.sumos = [];
    this.winnerSumo = null;
  }

  // Spawn idle breathing wrestlers on the Dohyo while browsing the Landing Screen
  spawnShowcaseSumos() {
    this.clearSumos();
    this.particles.clear();
    this.dohyo.reset();

    const previewList = SUMO_ROSTER.slice(0, 6);
    const radius = 5.2;
    previewList.forEach((config, idx) => {
      const angle = (idx / previewList.length) * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const facingAngle = Math.atan2(-x, -z);

      const sumo = new ChibiSumo(
        this.scene,
        {
          ...config,
          rosterIndex: idx,
          x,
          z,
          angle: facingAngle,
          isChampion: config.id === this.championId
        },
        this.particles
      );
      this.sumos.push(sumo);
    });
  }

  startNewMatch() {
    // 1. Hide victory modal & landing screen
    this.ui.hideVictory();
    this.ui.hideSignatureCallout();
    this.landing.hide();
    this.director.reset();
    this.spectatorCam.setDramaFocus(null);

    // 2. Clean up existing sumos
    this.clearSumos();
    this.particles.clear();
    this.dohyo.reset();

    // 3. Spawn selected wrestlers at safe inner radius (tighter arena if starting straight in a 1v1 duel!)
    const count = this.activeRoster.length;
    if (count === 2) {
      this.dohyo.shrinkTo(6.2);
    }
    const spawnRadius = count === 2 ? 2.6 : this.dohyo.initialRadius * 0.48;

    this.activeRoster.forEach((config, idx) => {
      const angle = (idx / count) * Math.PI * 2;
      const x = Math.cos(angle) * spawnRadius;
      const z = Math.sin(angle) * spawnRadius;

      // Face inward toward center
      const facingAngle = Math.atan2(-x, -z);

      const sumo = new ChibiSumo(
        this.scene,
        {
          ...config,
          rosterIndex: idx,
          x,
          z,
          angle: facingAngle,
          isChampion: config.id === this.championId
        },
        this.particles
      );

      this.sumos.push(sumo);
    });

    // 4. Update UI & Match State
    this.ui.renderRoster(this.sumos, this.championId);
    this.ui.updateRingRadius(this.dohyo.currentRadius, this.dohyo.initialRadius, this.sumos.length);
    this.matchActive = true;
    this.matchStartTime = performance.now();
    this.spectatorCam.setMode('action');

    // 5. Play countdown / match start sound & banner
    sound.playWoodClapper(1.0);
    setTimeout(() => sound.playWoodClapper(1.2), 220);
    setTimeout(() => sound.playWoodClapper(1.5), 440);

    const champ = this.activeRoster.find(s => s.id === this.championId);
    const champText = champ ? ` Rooting for: ${champ.name}! ⭐` : '';

    this.ui.showAnnouncement('HAKKEYOI...', `NOKOTTA! 💥 FIGHT!${champText}`, 1800);
  }

  // CORE MECHANIC: Ring reduces every time 1 character falls!
  onSumoEliminated(fallenSumo, killerId) {
    this.ui.markEliminated(fallenSumo);

    // Screen shake from the dramatic knockout
    this.spectatorCam.triggerShake(0.85);

    // Credit killer with a KO point + Hype surge
    if (killerId) {
      const killer = this.sumos.find(s => s.id === killerId);
      if (killer) {
        killer.kills += 1;
        addHype(killer, 25);
        this.ui.updateKills(killer.id, killer.kills);
      }
    }

    const aliveSumos = this.sumos.filter(s => s.isAlive && !s.isFalling);
    const survivors = aliveSumos.length;
    const initialCount = this.activeRoster.length;

    // Smooth camera focus on Final 2 showdown without slowing down gameplay speed
    if (survivors === 2 && !this.director.finalTwoTriggered) {
      this.director.finalTwoTriggered = true;
      const midX = (aliveSumos[0].pos.x + aliveSumos[1].pos.x) * 0.5;
      const midZ = (aliveSumos[0].pos.z + aliveSumos[1].pos.z) * 0.5;
      this.director.triggerSlowMo(1.0, 1.0, { x: midX, y: 1.0, z: midZ });
    }

    if (survivors > 1) {
      // 1. Calculate new contracted ring radius
      const fraction = (survivors - 1) / (initialCount - 1);
      const minRadius = 5.5;
      const maxRadius = this.dohyo.initialRadius;
      const newRadius = minRadius + (maxRadius - minRadius) * Math.pow(fraction, 0.75);

      // 2. Trigger Dohyo physical crumble and smooth boundary shrink
      this.dohyo.shrinkTo(newRadius);
      sound.playRingCrumble();
      this.spectatorCam.triggerShake(1.1);

      // 3. UI Alert
      this.ui.showAnnouncement(
        `SUMO OUT! ${survivors} REMAIN`,
        `DOHYO CRUMBLES & SHRINKS TO ${(newRadius * 2).toFixed(1)}m!`,
        1800,
        true
      );
      this.ui.updateRingRadius(newRadius, this.dohyo.initialRadius, survivors);

    } else {
      // TOURNAMENT CHAMPION FOUND! (No draws allowed — if survivors === 0 edge-case ever occurs, last fighter on ring wins!)
      const winner = aliveSumos[0] || fallenSumo;
      winner.isFalling = false;
      winner.isAlive = true;
      const wd = Math.sqrt(winner.pos.x * winner.pos.x + winner.pos.z * winner.pos.z);
      if (wd > this.dohyo.currentRadius - 0.4 && wd > 0.001) {
        const safeR = Math.max(0.5, this.dohyo.currentRadius - 0.5);
        winner.pos.x = (winner.pos.x / wd) * safeR;
        winner.pos.z = (winner.pos.z / wd) * safeR;
      }
      winner.pos.y = 0;

      this.matchActive = false;
      this.winnerSumo = winner;
      this.matchDuration = (performance.now() - this.matchStartTime) / 1000;

      // Stop any combat shaking & launch joyful celebration jump loop!
      winner.startVictoryCelebration();
      this.ui.hideSignatureCallout();

      sound.playGong();
      sound.playCrowdCheer();

      // Show floating winner banner directly above the jumping champion (no blocking modal!)
      this.ui.showVictory(winner, this.matchDuration, this.championId);
    }
  }

  animate(timestamp) {
    requestAnimationFrame(this.animate);

    if (this.contextLost) return;

    this.timer.update(timestamp);
    const rawDt = Math.min(this.timer.getDelta(), 0.1);
    this.fpsGovernor.tick(rawDt);

    const broadcast = this.director.step(rawDt);
    const dt = rawDt * this.simSpeed * broadcast.simScale;
    const elapsedTime = this.timer.getElapsed();

    // 1. Update AI decisions & Physics only during an active match (paused briefly during Hitstop freeze-frames!)
    if (this.matchActive && !broadcast.hitstopActive) {
      // 1v1 SUDDEN-DEATH SHRINK: Continuously tighten the dohyo down to 2.6m so 1v1 duels end fast and decisively!
      const activeAlive = this.sumos.filter(s => s.isAlive && !s.isFalling);
      if (activeAlive.length === 2 && this.dohyo.targetRadius > 2.6) {
        const nextR = Math.max(2.6, this.dohyo.targetRadius - 0.55 * dt);
        this.dohyo.targetRadius = nextR;
        this.dohyo.isShrinking = true;
        this.ui.updateRingRadius(this.dohyo.currentRadius, this.dohyo.initialRadius, 2);
      }

      this.ai.update(this.sumos, dt);
      this.physics.update(this.sumos, dt);
    }

    // 2. Update Chibi Sumo Animations & Meshes (including idle showcase breathing)
    if (!broadcast.hitstopActive) {
      this.sumos.forEach(s => s.update(dt, elapsedTime));
    }

    // 3. Update Ring, Sakura Petals, Clouds & Banners
    this.dohyo.update(dt, elapsedTime);

    // 4. Update Particle Systems (keep particles alive even during subtle hitstop!)
    this.particles.update(broadcast.hitstopActive ? rawDt * 0.25 : dt);

    // 5. Update Dynamic Spectator Camera (gentle orbit on landing; smoothly frame celebrating winner!)
    if (!this.matchActive && this.landing && !this.landing.landingScreen.classList.contains('hidden')) {
      this.spectatorCam.orbitAngles.theta += 0.18 * rawDt;
    }
    if (this.winnerSumo && this.winnerSumo.isCelebrating) {
      this.spectatorCam.setDramaFocus({
        x: this.winnerSumo.pos.x,
        y: 1.6,
        z: this.winnerSumo.pos.z
      });
    } else {
      this.spectatorCam.setDramaFocus(broadcast.focusPos);
    }
    this.spectatorCam.update(this.sumos, this.dohyo, dt, rawDt);

    // 6. Render 3D Scene
    this.renderer.render(this.scene, this.camera);

    // 7. Track floating victory banner directly above the jumping champion!
    if (this.winnerSumo && this.winnerSumo.isCelebrating) {
      this.winnerProjVec.set(
        this.winnerSumo.pos.x,
        this.winnerSumo.pos.y + 3.65,
        this.winnerSumo.pos.z
      );
      this.winnerProjVec.project(this.camera);
      const sx = (this.winnerProjVec.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-this.winnerProjVec.y * 0.5 + 0.5) * window.innerHeight;
      this.ui.updateVictoryBannerPosition(sx, sy);
    }
  }
}

// Start game once DOM is loaded
window.addEventListener('DOMContentLoaded', () => {
  installGlobalErrorHandlers();

  const loading = document.getElementById('loading-screen');
  if (!isWebGLAvailable()) {
    if (loading) loading.classList.add('done');
    showFatalScreen({
      title: 'WebGL is not available',
      message: 'tinukMurai! needs WebGL to draw its 3D arena. Try a recent version of Chrome, Edge, Firefox or Safari, and make sure hardware acceleration is enabled.',
      canRetry: false
    });
    return;
  }

  try {
    new GameApp();
  } catch (err) {
    console.error('[tinukMurai] Failed to start', err);
    if (loading) loading.classList.add('done');
    showFatalScreen({
      title: 'Could not start the game',
      message: 'Something went wrong while starting the 3D arena. Reloading usually fixes it.'
    });
  }
});
