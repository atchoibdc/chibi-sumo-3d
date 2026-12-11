// Adaptive graphics quality: picks a tier from device hints, honours user override
// (?quality=low|medium|high or localStorage) and can step down at runtime when FPS is poor.

export const QUALITY_TIERS = {
  high: { name: 'high', pixelRatioCap: 2, shadows: true, shadowMapSize: 2048, antialias: true, particleDensity: 1.0 },
  medium: { name: 'medium', pixelRatioCap: 1.5, shadows: true, shadowMapSize: 1024, antialias: true, particleDensity: 0.6 },
  low: { name: 'low', pixelRatioCap: 1, shadows: false, shadowMapSize: 512, antialias: false, particleDensity: 0.3 }
};

const TIER_ORDER = ['high', 'medium', 'low'];
const STORAGE_KEY = 'tinukmurai.quality';

function safeStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getStoredQuality() {
  const store = safeStorage();
  const value = store && store.getItem(STORAGE_KEY);
  return QUALITY_TIERS[value] ? value : null;
}

export function storeQuality(name) {
  const store = safeStorage();
  if (store && QUALITY_TIERS[name]) store.setItem(STORAGE_KEY, name);
}

// Pure function so it can be unit-tested with fake navigator-like hints.
export function detectQualityTier({ search = '', stored = null, cores = 8, memory = 8, coarsePointer = false, width = 1920 } = {}) {
  const forced = new URLSearchParams(search).get('quality');
  if (forced && QUALITY_TIERS[forced]) return forced;
  if (stored && QUALITY_TIERS[stored]) return stored;

  const isMobile = coarsePointer || width < 820;
  if (isMobile && (memory <= 4 || cores <= 4)) return 'low';
  if (isMobile) return 'medium';
  if (memory <= 4 || cores <= 4) return 'medium';
  return 'high';
}

export function detectQualityFromEnvironment() {
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  return detectQualityTier({
    search: typeof location !== 'undefined' ? location.search : '',
    stored: getStoredQuality(),
    cores: nav.hardwareConcurrency || 8,
    memory: nav.deviceMemory || 8,
    coarsePointer: typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches,
    width: typeof window !== 'undefined' ? window.innerWidth : 1920
  });
}

export function lowerTier(name) {
  const idx = TIER_ORDER.indexOf(name);
  return idx >= 0 && idx < TIER_ORDER.length - 1 ? TIER_ORDER[idx + 1] : null;
}

// Watches frame times and asks for a lower tier after sustained poor FPS.
export class FpsGovernor {
  constructor({ onDowngrade, minFps = 38, windowSeconds = 3, warmupSeconds = 4 } = {}) {
    this.onDowngrade = onDowngrade;
    this.minFps = minFps;
    this.windowSeconds = windowSeconds;
    this.warmupSeconds = warmupSeconds;
    this.reset();
  }

  reset() {
    this.elapsed = 0;
    this.frames = 0;
    this.windowTime = 0;
  }

  // dt in real seconds (not scaled by sim speed). Ignores long stalls (tab switch).
  tick(dt) {
    if (dt <= 0 || dt > 0.5) return;
    this.elapsed += dt;
    if (this.elapsed < this.warmupSeconds) return;
    this.frames += 1;
    this.windowTime += dt;
    if (this.windowTime >= this.windowSeconds) {
      const fps = this.frames / this.windowTime;
      this.frames = 0;
      this.windowTime = 0;
      if (fps < this.minFps && this.onDowngrade) this.onDowngrade(fps);
    }
  }
}
