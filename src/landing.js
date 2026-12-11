import { SUMO_ROSTER } from './roster.js';
import {
  MAX_SQUAD,
  toggleSquadMember,
  ensureChampionInSquad,
  pickRandomIds,
  isValidSquadSize
} from './squad.js';

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

export class LandingManager {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.landingScreen = document.getElementById('landing-screen');
    this.viewport = document.getElementById('landing-roster-slider');
    this.prevBtn = document.getElementById('slider-prev');
    this.nextBtn = document.getElementById('slider-next');
    this.dotsEl = document.getElementById('slider-dots');
    this.positionEl = document.getElementById('slider-position');
    this.selectedCountEl = document.getElementById('selected-count-badge');
    this.startBtn = document.getElementById('btn-start-brawl');
    this.championBanner = document.getElementById('champion-picked-banner');

    // Default: select the first 10 wrestlers
    this.selectedIds = new Set(SUMO_ROSTER.slice(0, MAX_SQUAD).map(s => s.id));
    this.championId = SUMO_ROSTER[0].id; // Default champion
    this.activeIndex = 0;
    this.cards = [];
    this.dots = [];
    this.toastTimer = null;
    this.scrollRaf = 0;

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'landing-toast';
    this.toastEl.setAttribute('role', 'status');
    document.body.appendChild(this.toastEl);

    this.init();
  }

  init() {
    this.renderSlides();
    this.setupSlider();
    this.setupQuickButtons();
    this.updateUI();
    this.updateActiveFromScroll();

    if (this.startBtn) {
      this.startBtn.addEventListener('click', () => {
        if (!isValidSquadSize(this.selectedIds.size)) {
          this.toast('Pick between 2 and 10 wrestlers for the battle!');
          return;
        }
        // Champion must be fighting: fall back to the first selected wrestler
        if (!this.selectedIds.has(this.championId)) {
          this.championId = [...this.selectedIds][0];
        }
        const selectedWrestlers = SUMO_ROSTER.filter(s => this.selectedIds.has(s.id));
        this.hide();
        this.callbacks.onStartMatch(selectedWrestlers, this.championId);
      });
    }
  }

  toast(message) {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('visible'), 2400);
  }

  // ---------- Slides ----------

  renderSlides() {
    if (!this.viewport) return;
    this.viewport.innerHTML = '';
    this.cards = [];
    this.dots = [];
    if (this.dotsEl) this.dotsEl.innerHTML = '';
    const total = SUMO_ROSTER.length;

    SUMO_ROSTER.forEach((sumo, index) => {
      const name = escapeHtml(sumo.name);
      const colorHex = '#' + sumo.mawashiColor.toString(16).padStart(6, '0');
      const avatarHtml = sumo.portraitUrl
        ? `<div class="card-avatar has-portrait" style="background: radial-gradient(circle at 50% 60%, ${colorHex}dd, ${colorHex}55); border-color: ${colorHex};">
             <img class="card-portrait-img" src="${escapeHtml(sumo.portraitUrl)}" alt="${name} portrait" width="166" height="166" loading="lazy" draggable="false" />
           </div>`
        : `<div class="card-avatar" style="background: ${colorHex};" role="img" aria-label="${name} avatar">
             <span class="card-avatar-knot"></span>
           </div>`;

      const card = document.createElement('article');
      card.className = 'landing-card';
      card.id = `landing-card-${sumo.id}`;
      card.setAttribute('role', 'group');
      card.setAttribute('aria-roledescription', 'slide');
      card.setAttribute('aria-label', `${sumo.name}, ${index + 1} of ${total}`);

      card.innerHTML = `
        <div class="card-head">
          <span class="card-index">#${String(index + 1).padStart(2, '0')}</span>
          <span class="card-state" data-role="state">BENCH</span>
        </div>
        ${avatarHtml}
        <div class="card-meta">
          <h3 class="card-name">${name}</h3>
          <span class="card-title">${escapeHtml(sumo.title)}</span>
        </div>
        <div class="card-archetype" style="justify-content:center;">
          <span class="archetype-badge">${escapeHtml(sumo.personality)}</span>
        </div>
        <div class="card-stats">
          ${this.statRow('Mass', 'mass', sumo.mass / 1.6)}
          ${this.statRow('Speed', 'speed', sumo.speed / 1.5)}
          ${this.statRow('Aggro', 'aggro', sumo.aggression / 1.6)}
        </div>
        <div class="card-actions">
          <button type="button" class="btn-select-toggle" data-role="select"></button>
          <button type="button" class="btn-champion-pick" data-role="champion"></button>
        </div>
      `;

      card.querySelector('[data-role="select"]').addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleSelection(sumo.id);
      });
      card.querySelector('[data-role="champion"]').addEventListener('click', (e) => {
        e.stopPropagation();
        this.setChampion(sumo.id);
      });
      // Clicking a side card brings it to the centre; keyboard focus does the same
      card.addEventListener('click', () => {
        if (this.suppressClick) return;
        if (this.activeIndex !== index) this.goTo(index);
      });
      card.addEventListener('focusin', () => {
        if (this.activeIndex !== index) this.goTo(index);
      });

      this.viewport.appendChild(card);
      this.cards.push(card);

      if (this.dotsEl) {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'slider-dot';
        dot.setAttribute('aria-label', `Go to ${sumo.name}`);
        dot.addEventListener('click', () => this.goTo(index));
        this.dotsEl.appendChild(dot);
        this.dots.push(dot);
      }
    });
  }

  statRow(label, cls, ratio) {
    const pct = Math.max(4, Math.min(100, Math.round(ratio * 100)));
    return `<div class="stat-bar-group">
      <span class="stat-label">${label}</span>
      <div class="stat-track"><div class="stat-fill ${cls}" style="width: ${pct}%;"></div></div>
    </div>`;
  }

  // ---------- Slider behaviour ----------

  setupSlider() {
    if (!this.viewport) return;

    if (this.prevBtn) this.prevBtn.addEventListener('click', () => this.goTo(this.activeIndex - 1));
    if (this.nextBtn) this.nextBtn.addEventListener('click', () => this.goTo(this.activeIndex + 1));

    this.viewport.addEventListener('scroll', () => {
      if (this.scrollRaf) return;
      this.scrollRaf = requestAnimationFrame(() => {
        this.scrollRaf = 0;
        this.updateActiveFromScroll();
      });
    }, { passive: true });

    this.viewport.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); this.goTo(this.activeIndex + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); this.goTo(this.activeIndex - 1); }
      else if (e.key === 'Home') { e.preventDefault(); this.goTo(0); }
      else if (e.key === 'End') { e.preventDefault(); this.goTo(this.cards.length - 1); }
      else if (e.key === 'Enter' || e.key === ' ') {
        if (e.target === this.viewport) {
          e.preventDefault();
          this.toggleSelection(SUMO_ROSTER[this.activeIndex].id);
        }
      }
    });

    window.addEventListener('resize', () => this.goTo(this.activeIndex, false));

    // Click-and-drag scrolling for mouse users (touch/pen already scroll natively)
    let startX = 0;
    let startScroll = 0;
    let pressed = false;
    let dragged = false;
    this.suppressClick = false;

    this.viewport.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      if (e.target.closest('button')) return;
      pressed = true;
      dragged = false;
      startX = e.clientX;
      startScroll = this.viewport.scrollLeft;
    });
    window.addEventListener('pointermove', (e) => {
      if (!pressed) return;
      const dx = e.clientX - startX;
      if (!dragged && Math.abs(dx) > 6) {
        dragged = true;
        this.viewport.classList.add('is-dragging');
      }
      if (dragged) this.viewport.scrollLeft = startScroll - dx;
    });
    const endDrag = () => {
      if (!pressed) return;
      pressed = false;
      if (dragged) {
        this.suppressClick = true;
        setTimeout(() => { this.suppressClick = false; }, 0);
        this.viewport.classList.remove('is-dragging');
        // Re-enable snapping, then settle on the nearest card
        this.updateActiveFromScroll();
        this.goTo(this.activeIndex);
      }
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  }

  goTo(index, smooth = true) {
    if (!this.viewport || this.cards.length === 0) return;
    const clamped = Math.max(0, Math.min(this.cards.length - 1, index));
    const card = this.cards[clamped];
    const left = card.offsetLeft + card.offsetWidth / 2 - this.viewport.clientWidth / 2;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.viewport.scrollTo({ left, behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
    this.setActive(clamped);
  }

  updateActiveFromScroll() {
    if (!this.viewport || this.cards.length === 0) return;
    const center = this.viewport.scrollLeft + this.viewport.clientWidth / 2;
    let best = 0;
    let bestDist = Infinity;
    this.cards.forEach((card, i) => {
      const dist = Math.abs(card.offsetLeft + card.offsetWidth / 2 - center);
      if (dist < bestDist) { bestDist = dist; best = i; }
    });
    this.setActive(best);
  }

  setActive(index) {
    this.activeIndex = index;
    this.cards.forEach((card, i) => card.classList.toggle('active', i === index));
    this.dots.forEach((dot, i) => {
      dot.classList.toggle('active', i === index);
      if (i === index) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
    if (this.positionEl) this.positionEl.textContent = `${index + 1} / ${this.cards.length}`;
    if (this.prevBtn) this.prevBtn.disabled = index === 0;
    if (this.nextBtn) this.nextBtn.disabled = index === this.cards.length - 1;
  }

  // ---------- Selection ----------

  setupQuickButtons() {
    const bind = (id, handler) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', handler);
    };

    bind('btn-quick-10', () => {
      this.selectedIds = new Set(SUMO_ROSTER.slice(0, MAX_SQUAD).map(s => s.id));
      this.afterBulkSelection();
    });
    bind('btn-quick-random6', () => {
      this.selectedIds = pickRandomIds(SUMO_ROSTER, 6);
      this.afterBulkSelection();
    });
    bind('btn-quick-random10', () => {
      this.selectedIds = pickRandomIds(SUMO_ROSTER, MAX_SQUAD);
      this.afterBulkSelection();
    });
    bind('btn-quick-clear', () => {
      this.selectedIds.clear();
      this.updateUI();
    });
  }

  // After a bulk change keep the champion fighting if possible
  afterBulkSelection() {
    if (!this.selectedIds.has(this.championId) && this.selectedIds.size > 0) {
      this.championId = [...this.selectedIds][0];
    }
    this.updateUI();
  }

  toggleSelection(id) {
    const result = toggleSquadMember(this.selectedIds, id);
    if (result.error) {
      this.toast(result.error);
      return;
    }
    this.selectedIds = result.ids;
    // If the champion was benched, hand the title to the first remaining fighter
    if (!this.selectedIds.has(this.championId)) {
      this.championId = [...this.selectedIds][0];
    }
    this.updateUI();
  }

  setChampion(id) {
    this.championId = id;
    this.selectedIds = ensureChampionInSquad(this.selectedIds, id);
    this.updateUI();
  }

  updateUI() {
    // 1. Cards + dots
    SUMO_ROSTER.forEach((sumo, i) => {
      const card = this.cards[i];
      if (!card) return;
      const isSelected = this.selectedIds.has(sumo.id);
      const isChamp = this.championId === sumo.id;

      card.classList.toggle('selected', isSelected);
      card.classList.toggle('champion-card', isChamp);

      const state = card.querySelector('[data-role="state"]');
      if (state) state.textContent = isChamp ? '⭐ CHAMPION' : isSelected ? '✓ IN SQUAD' : 'BENCH';

      const selectBtn = card.querySelector('[data-role="select"]');
      if (selectBtn) {
        selectBtn.textContent = isSelected ? '✓ In Squad (tap to remove)' : '+ Add to Squad';
        selectBtn.classList.toggle('active', isSelected);
        selectBtn.setAttribute('aria-pressed', String(isSelected));
      }

      const champBtn = card.querySelector('[data-role="champion"]');
      if (champBtn) {
        champBtn.textContent = isChamp ? '⭐ YOUR CHAMPION' : '⭐ Root For Champion';
        champBtn.classList.toggle('active', isChamp);
        champBtn.setAttribute('aria-pressed', String(isChamp));
      }

      const dot = this.dots[i];
      if (dot) {
        dot.classList.toggle('selected', isSelected && !isChamp);
        dot.classList.toggle('champion', isChamp);
      }
    });

    // 2. Update count badge
    if (this.selectedCountEl) {
      this.selectedCountEl.textContent = `${this.selectedIds.size} / ${MAX_SQUAD} WRESTLERS`;
    }

    // 3. Update Champion Banner
    if (this.championBanner) {
      const champ = SUMO_ROSTER.find(s => s.id === this.championId);
      if (champ) {
        const colorHex = '#' + champ.mawashiColor.toString(16).padStart(6, '0');
        const champAvatar = champ.portraitUrl
          ? `<span class="champ-avatar has-portrait" style="background: ${colorHex};"><img src="${escapeHtml(champ.portraitUrl)}" alt="" /></span>`
          : `<span class="champ-avatar" style="background: ${colorHex};"></span>`;
        this.championBanner.innerHTML = `
          <span class="champ-label">YOUR CHAMPION:</span>
          ${champAvatar}
          <span class="champ-name">${escapeHtml(champ.name)}</span>
          <span class="champ-title">${escapeHtml(champ.title)}</span>
        `;
      }
    }

    // 4. Update Start Button state
    if (this.startBtn) {
      const valid = isValidSquadSize(this.selectedIds.size);
      this.startBtn.disabled = !valid;
      this.startBtn.style.opacity = valid ? '1' : '0.5';
    }
  }

  show() {
    if (this.landingScreen) {
      this.landingScreen.classList.remove('hidden');
      this.landingScreen.inert = false;
      document.body.classList.add('on-landing');
      this.updateUI();
      this.goTo(this.activeIndex, false);
    }
  }

  hide() {
    if (this.landingScreen) {
      this.landingScreen.classList.add('hidden');
      this.landingScreen.inert = true;
      document.body.classList.remove('on-landing');
    }
  }
}
