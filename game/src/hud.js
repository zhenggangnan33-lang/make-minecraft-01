// The Upfall interface: Aether clock, Emberglass tally, score, feat ribbons,
// hotbar, biome names, title and ending overlays.

export const FEATS = [
  { id: 'first-fall', name: 'First Fall', hint: 'Flip gravity once' },
  { id: 'upfaller', name: 'Upfaller', hint: 'Land on the ceiling island' },
  { id: 'downreacher', name: 'Downreacher', hint: 'Return to the floor island' },
  { id: 'emberbitten', name: 'Emberbitten', hint: 'Collect your first shard' },
  { id: 'twinlight', name: 'Twinlight', hint: 'Collect from both islands' },
  { id: 'emberheart', name: 'Emberheart', hint: 'Hold 8 Emberglass at once' },
  { id: 'deep-delver', name: 'Deep Delver', hint: 'Mine 25 blocks' },
  { id: 'sky-mason', name: 'Sky Mason', hint: 'Place 20 blocks' },
];

const $ = (id) => document.getElementById(id);

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createHud() {
  const root = $('hud');
  const aetherFill = $('aether-fill');
  const aetherValue = $('aether-value');
  const aetherMax = $('aether-max');
  const shardCount = $('shard-count');
  const shardPips = $('shard-pips');
  const scoreValue = $('score-value');
  const timeValue = $('time-value');
  const gravityTag = $('gravity-tag');
  const gravityArrow = $('gravity-arrow');
  const biomeName = $('biome-name');
  const biomeLine = $('biome-line');
  const biomeBanner = $('biome-banner');
  const nearest = $('nearest-text');
  const warning = $('aether-warning');
  const crosshair = $('crosshair');
  const mineRing = $('mine-ring');
  const hotbar = $('hotbar');
  const toasts = $('toasts');
  const featPanel = $('feat-panel');
  const featList = $('feat-list');
  const title = $('title-screen');
  const end = $('end-screen');
  const hurt = $('hurt-vignette');
  const titleSeed = $('title-seed');
  const titleFeats = $('title-feats');
  const endKicker = $('end-kicker');
  const endTitle = $('end-title');
  const endSub = $('end-sub');
  const endScore = $('end-score');
  const endBreakdown = $('end-breakdown');
  const endFeats = $('end-feats');
  const endSeed = $('end-seed');

  const pips = [];
  for (let i = 0; i < 15; i++) {
    const pip = document.createElement('span');
    pip.className = 'shard-pip';
    shardPips.appendChild(pip);
    pips.push(pip);
  }

  const featChips = new Map();
  for (const feat of FEATS) {
    const chip = document.createElement('div');
    chip.className = 'feat-chip';
    chip.dataset.feat = feat.id;
    chip.title = feat.hint;
    chip.innerHTML = `<span class="feat-dot"></span><span class="feat-name">${feat.name}</span>`;
    featList.appendChild(chip);
    featChips.set(feat.id, chip);
  }

  let lastBiome = '';
  let bannerTimer = 0;
  let toastCount = 0;

  const api = {
    setVisible(on) {
      root.classList.toggle('visible', on);
    },

    update(state) {
      const pct = Math.max(0, Math.min(100, (state.aether / state.maxAether) * 100));
      aetherFill.style.width = `${pct}%`;
      aetherFill.classList.toggle('low', pct < 34);
      aetherFill.classList.toggle('critical', pct < 15);
      aetherValue.textContent = Math.ceil(state.aether);
      aetherMax.textContent = state.maxAether;
      shardCount.textContent = state.shards;
      scoreValue.textContent = Math.floor(state.score).toLocaleString('en-US');
      timeValue.textContent = formatTime(state.time);
      for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('lit', i < state.shards);
      crosshair.classList.toggle('targeting', !!state.targeting);
      mineRing.style.opacity = state.mining > 0 ? '1' : '0';
      mineRing.style.setProperty('--mine', `${Math.round(state.mining * 100)}%`);

      const up = state.gravity > 0;
      gravityTag.classList.toggle('up', up);
      gravityTag.querySelector('.gravity-word').textContent = up ? 'UPFALL' : 'UNDERREACH';
      gravityArrow.textContent = up ? '↑' : '↓';

      if (state.biome && state.biome.name !== lastBiome) {
        lastBiome = state.biome.name;
        biomeName.textContent = state.biome.name;
        biomeLine.textContent = state.biome.label;
        biomeBanner.style.setProperty('--biome', `#${state.biome.glow.toString(16).padStart(6, '0')}`);
        biomeBanner.classList.remove('show');
        void biomeBanner.offsetWidth;
        biomeBanner.classList.add('show');
        clearTimeout(bannerTimer);
        bannerTimer = setTimeout(() => biomeBanner.classList.remove('show'), 3400);
      }

      if (state.nearest) nearest.textContent = state.nearest;
      warning.classList.toggle('show', !!state.warning);
      if (state.warning) warning.textContent = state.warning;
      hurt.style.opacity = state.hurt ? String(Math.min(0.55, state.hurt)) : '0';

      const earned = state.feats instanceof Set ? state.feats : new Set(state.feats || []);
      for (const [id, chip] of featChips) chip.classList.toggle('earned', earned.has(id));
      featPanel.classList.toggle('complete', earned.size === FEATS.length);
      $('feat-count').textContent = `${earned.size}/8`;
      titleFeats.textContent = `${earned.size} / 8 feats`;
    },

    setHotbar(blocks, selected) {
      hotbar.innerHTML = '';
      blocks.forEach((block, index) => {
        const slot = document.createElement('div');
        slot.className = 'hotbar-slot' + (index === selected ? ' selected' : '');
        const color = `#${block.color.toString(16).padStart(6, '0')}`;
        slot.innerHTML = `
          <span class="hotbar-key">${index + 1}</span>
          <span class="hotbar-block" style="--block:${color}"></span>
          <span class="hotbar-name">${block.name}</span>
        `;
        hotbar.appendChild(slot);
      });
    },

    toast(text, tone = '') {
      const el = document.createElement('div');
      el.className = `toast ${tone}`;
      el.textContent = text;
      toasts.appendChild(el);
      toastCount++;
      requestAnimationFrame(() => el.classList.add('in'));
      setTimeout(() => {
        el.classList.remove('in');
        setTimeout(() => el.remove(), 300);
      }, 2500);
      while (toasts.children.length > 4) toasts.firstChild.remove();
    },

    flashShard() {
      document.body.classList.remove('shard-flash');
      void document.body.offsetWidth;
      document.body.classList.add('shard-flash');
      setTimeout(() => document.body.classList.remove('shard-flash'), 700);
    },

    showTitle(seed) {
      title.classList.remove('hidden');
      title.classList.add('visible');
      end.classList.add('hidden');
      end.classList.remove('visible');
      titleSeed.textContent = `SEED ${seed}`;
      api.setVisible(false);
    },

    hideTitle() {
      title.classList.add('hidden');
      title.classList.remove('visible');
    },

    showEnd(result, seed) {
      end.classList.remove('hidden');
      end.classList.add('visible');
      end.classList.toggle('win', result.win);
      endKicker.textContent = result.win ? 'THE SKY OPENS' : 'THE RUN ENDS';
      endTitle.textContent = result.win ? 'DAWN RISES' : result.title;
      endSub.textContent = result.win
        ? 'Fifteen shards, both islands, one impossible sky. The Aether holds.'
        : result.sub;
      endScore.textContent = Math.floor(result.score).toLocaleString('en-US');
      endBreakdown.innerHTML = result.breakdown
        .map((row) => `<div class="breakdown-row"><span>${row.label}</span><b>${row.value}</b></div>`)
        .join('');
      endFeats.textContent = `${result.feats.size} / 8 feats · ${result.timeText} survived`;
      endSeed.textContent = `SEED ${seed}`;
      api.setVisible(false);
    },

    hideEnd() {
      end.classList.add('hidden');
      end.classList.remove('visible');
    },

    resetBiome() {
      lastBiome = '';
    },
  };

  return api;
}
