// Pulse Parade — DOM screens: start, title, stage select, settings, calibration,
// results, pause, HUD and the debug overlay. The canvas renders behind all of them.

import { RANK_LABEL } from './judge.js';
import { progress, settings, setSetting, resetProgress, cleared } from './save.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(app) {
    this.app = app;
    this.current = 'start';
    this.screens = {
      start: $('scr-start'), title: $('scr-title'), select: $('scr-select'), settings: $('scr-settings'),
      calib: $('scr-calib'), results: $('scr-results'), pause: $('scr-pause'),
    };
    this.hud = $('hud');
    this.debugEl = $('debug');
    this.cardEls = [];
  }

  init() {
    const app = this.app;
    document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => app.go(b.dataset.go)));
    $('btn-pause').addEventListener('click', () => app.pause());
    $('pause-resume').addEventListener('click', () => app.resume());
    $('pause-restart').addEventListener('click', () => app.restart());
    $('pause-quit').addEventListener('click', () => app.quitStage());
    $('res-retry').addEventListener('click', () => app.restart());
    $('res-stages').addEventListener('click', () => app.go('select'));
    $('res-next').addEventListener('click', () => app.playNext());
    $('calib-back').addEventListener('click', () => app.leaveCalibration(false));
    $('calib-retry').addEventListener('click', () => app.startCalibration());
    $('calib-save').addEventListener('click', () => app.leaveCalibration(true));
    $('btn-reset').addEventListener('click', (e) => {
      const b = e.currentTarget;
      if (b.dataset.armed) { resetProgress(); b.textContent = 'Progress cleared'; delete b.dataset.armed; this.refreshCards(); }
      else { b.dataset.armed = '1'; b.textContent = 'Tap again to confirm'; setTimeout(() => { delete b.dataset.armed; b.textContent = 'Reset progress'; }, 3000); }
    });
    this.bindSettings();
    this.buildCards();
  }

  show(name) {
    this.current = name;
    for (const k in this.screens) this.screens[k].classList.toggle('active', k === name);
    this.hud.hidden = name !== 'stage';
    if (name === 'select') this.refreshCards();
    if (name === 'settings') this.syncSettings();
    // keyboard users: focus the first sensible control
    const scr = this.screens[name];
    if (scr && name !== 'results') {
      const f = scr.querySelector('.btn.primary, .card:not(.locked), .btn');
      if (f && name !== 'start') setTimeout(() => f.focus({ preventScroll: true }), 30);
    }
  }

  // ─── Settings ────────────────────────────────────────────────────────────────
  bindSettings() {
    const app = this.app;
    const vol = (key) => {
      const el = $('set-' + key), out = $('out-' + key);
      el.addEventListener('input', () => {
        const v = el.value / 100;
        setSetting(key, v); out.textContent = el.value + '%';
        app.applySettings();
      });
      el.addEventListener('change', () => app.audio.ready && app.audio.blip(app.audio.time, 660, 990, 0.06, 0.2));
    };
    vol('master'); vol('music'); vol('sfx');
    const off = $('set-offset');
    const setOff = (v) => {
      v = Math.max(-250, Math.min(250, Math.round(v)));
      setSetting('offsetMs', v);
      off.value = v; $('out-offset').textContent = (v > 0 ? '+' : '') + v + ' ms';
      app.applySettings();
    };
    off.addEventListener('input', () => setOff(+off.value));
    $('off-minus').addEventListener('click', () => setOff(settings().offsetMs - 5));
    $('off-plus').addEventListener('click', () => setOff(settings().offsetMs + 5));
    $('set-flash').addEventListener('change', (e) => { setSetting('reducedFlash', e.target.checked); app.applySettings(); });
    $('set-motion').addEventListener('change', (e) => { setSetting('reducedMotion', e.target.checked); app.applySettings(); });
  }

  syncSettings() {
    const s = settings();
    for (const k of ['master', 'music', 'sfx']) {
      $('set-' + k).value = Math.round(s[k] * 100);
      $('out-' + k).textContent = Math.round(s[k] * 100) + '%';
    }
    $('set-offset').value = s.offsetMs;
    $('out-offset').textContent = (s.offsetMs > 0 ? '+' : '') + s.offsetMs + ' ms';
    $('set-flash').checked = !!s.reducedFlash;
    $('set-motion').checked = !!s.reducedMotion;
  }

  // ─── Stage cards ─────────────────────────────────────────────────────────────
  buildCards() {
    const wrap = $('cards');
    wrap.innerHTML = '';
    this.cardEls = [];
    const list = this.app.allStages;
    list.forEach((Stage, i) => {
      const m = Stage.meta;
      const card = document.createElement('button');
      card.className = 'card' + (m.remix ? ' remix' : '');
      card.innerHTML =
        `<canvas width="480" height="270" aria-hidden="true"></canvas>` +
        `<div class="info"><span class="num">${m.remix ? 'Bonus' : 'Stage ' + (i + 1)}</span>` +
        `<span class="name">${m.title}</span><span class="meta">${m.blurb} · ${m.bpmLabel || m.bpm + ' BPM'}</span>` +
        `<span class="best"></span></div><span class="medal-slot"></span><span class="lock" aria-hidden="true">🔒</span>`;
      card.addEventListener('click', () => { if (!card.classList.contains('locked')) this.app.playStage(Stage); });
      wrap.appendChild(card);
      const cv = card.querySelector('canvas');
      const ctx = cv.getContext('2d');
      try { Stage.drawThumb(ctx, cv.width, cv.height); } catch (e) { console.error(e); }
      this.cardEls.push({ card, Stage });
    });
    this.refreshCards();
  }

  refreshCards() {
    const prog = progress();
    for (const { card, Stage } of this.cardEls) {
      const m = Stage.meta;
      const unlocked = this.app.isUnlocked(Stage);
      card.classList.toggle('locked', !unlocked);
      card.setAttribute('aria-disabled', unlocked ? 'false' : 'true');
      card.querySelector('.lock').style.display = unlocked ? 'none' : '';
      const p = prog[m.id];
      const best = card.querySelector('.best');
      const medal = card.querySelector('.medal-slot');
      if (p && p.rank) {
        best.innerHTML = `<span class="rank-tag rank-${p.rank}">${RANK_LABEL[p.rank]}</span>` +
          `<span>${p.score.toLocaleString()} pts · ${p.accuracy.toFixed(0)}%</span>`;
        const kind = p.rank === 'superb' ? 'gold' : p.rank === 'ok' ? 'silver' : '';
        medal.innerHTML = kind
          ? `<span class="medal ${kind}" title="${kind === 'gold' ? 'Superb medal' : 'OK medal'}">${kind === 'gold' ? 'S' : 'OK'}${p.flawless ? '<span class="star" title="No misses">★</span>' : ''}</span>`
          : '';
      } else {
        best.innerHTML = unlocked ? '<span style="opacity:.7">Not played yet</span>' : '<span style="opacity:.7">Locked</span>';
        medal.innerHTML = '';
      }
      card.setAttribute('aria-label', `${m.title}. ${unlocked ? (p && p.rank ? 'Best: ' + RANK_LABEL[p.rank] : 'Not played') : 'Locked'}`);
    }
  }

  // ─── Results ─────────────────────────────────────────────────────────────────
  showResults(Stage, s, extra) {
    $('res-stage').textContent = Stage.meta.title;
    const r = $('res-rank');
    r.className = 'stamp ' + s.rank;
    r.textContent = RANK_LABEL[s.rank];
    // restart the stamp animation
    void r.offsetWidth;
    $('res-comment').textContent = s.comment;
    $('res-score').textContent = s.score.toLocaleString();
    $('res-acc').textContent = s.accuracy.toFixed(1) + '%';
    $('res-p').textContent = s.perfect;
    $('res-g').textContent = s.good;
    $('res-m').textContent = s.miss;
    $('res-combo').textContent = s.maxCombo;
    $('res-unlock').textContent = extra.unlocked ? `New stage unlocked: ${extra.unlocked}!` : extra.newBest ? 'New best score!' : '';
    const next = $('res-next');
    next.hidden = !extra.next;
    // Players are often still tapping when the song ends: ignore the buttons briefly so a
    // late Space/tap cannot restart the stage by accident.
    const btns = this.screens.results.querySelectorAll('button');
    btns.forEach((b) => { b.disabled = true; });
    this.show('results');
    setTimeout(() => {
      btns.forEach((b) => { b.disabled = false; });
      const f = next.hidden ? $('res-retry') : next;
      if (this.current === 'results') f.focus({ preventScroll: true });
    }, 900);
  }

  calibMessage(html, showButtons, canSave = false) {
    $('calib-msg').innerHTML = html;
    $('calib-buttons').hidden = !showButtons;
    $('calib-save').disabled = !canSave;
  }

  setDebug(on) { this.debugEl.hidden = !on; }
  debugText(s) { this.debugEl.textContent = s; }

  /** Quick check: are we cleared? (re-export for main) */
  cleared(id) { return cleared(id); }
}
