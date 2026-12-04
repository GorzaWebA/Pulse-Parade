// Pulse Parade — DOM screens: start, title, stage select, settings, calibration,
// results, pause, HUD and the debug overlay. Every word is drawn with the game's own
// lettering (src/lettering.js); the canvas renders behind all of it.

import { RANK_LABEL } from './judge.js';
import { progress, settings, setSetting, resetProgress, cleared } from './save.js';
import { lettersSVG, setLetters, measure, INK } from './lettering.js';

const $ = (id) => document.getElementById(id);

export const TAGLINE = [
  'Pulse Parade is a feel-the-beat game with no tutorials to read.',
  'Watch, listen, and tap in time with a cast of odd little characters.',
  'Nail the groove to earn a Superb rating; miss it and the beat moves on without you.',
];

// Lettering presets (sizes are cap heights at the SVG's natural size; CSS sets final height)
const P = {
  btn: { fill: INK, outline: 0, shadow: 0, weight: 2.5 },
  btnLight: { fill: '#fff4e0', outline: 1.1, shadow: 0, weight: 2.4 },
  h1: { fill: '#ffd23f', outline: 1.3, shadow: 1 },
  label: { fill: INK, outline: 0, shadow: 0, weight: 2.3 },
  small: { fill: INK, outline: 0, shadow: 0, weight: 2.2, gap: 1.3 },
  note: { fill: '#fff4e0', outline: 0, shadow: 0, weight: 2.2, gap: 1.3 },
};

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
    this.logos = [];
  }

  init() {
    const app = this.app;
    this.letterize(document);
    this.buildLogos();
    this.buildTicker();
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
      if (b.dataset.armed) { resetProgress(); this.btnText(b, 'Progress cleared'); delete b.dataset.armed; this.refreshCards(); }
      else {
        b.dataset.armed = '1'; this.btnText(b, 'Tap again to confirm');
        setTimeout(() => { if (b.dataset.armed) { delete b.dataset.armed; this.btnText(b, 'Reset progress'); } }, 3000);
      }
    });
    this.bindSettings();
    this.buildCards();
  }

  // ─── Lettering helpers ─────────────────────────────────────────────────────────
  letterize(root) {
    root.querySelectorAll('[data-lt]').forEach((el) => {
      const text = el.dataset.lt;
      const preset = el.dataset.ltPreset || (el.classList.contains('danger') ? 'btnLight' : el.classList.contains('btn') ? 'btn' : 'label');
      setLetters(el, text, 20, P[preset]);
      if (el.tagName === 'BUTTON' && !el.getAttribute('aria-label')) el.setAttribute('aria-label', text);
    });
  }

  btnText(b, text) {
    setLetters(b, text, 20, b.classList.contains('danger') ? P.btnLight : P.btn);
    b.setAttribute('aria-label', text);
  }

  /** Word-wrap lettering into lines no wider than maxUnits (cap height 10 units). */
  wrapLines(text, maxUnits) {
    const words = text.toUpperCase().split(/\s+/);
    const lines = [];
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (line && measure(t, 10, P.small) > maxUnits) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }

  setWrapped(el, text, maxUnits, preset) {
    el.innerHTML = this.wrapLines(text, maxUnits).map((l) => lettersSVG(l, 20, preset)).join('') + `<span class="sr">${text}</span>`;
  }

  buildLogos() {
    // PULSE / PARADE: each letter tilts and bobs like marchers in a line
    const l1 = lettersSVG('PULSE', 40, { fill: '#ffd23f', wave: 0.5, tilt: 0.07, outline: 1.35, shadow: 1.2, cls: 'l1' });
    const l2 = lettersSVG('PARADE', 40, { fill: '#ff5fa2', wave: 0.6, tilt: 0.06, outline: 1.35, shadow: 1.2, cls: 'l2' });
    document.querySelectorAll('[data-logo]').forEach((el) => {
      const sr = el.querySelector('.sr');
      el.innerHTML = l1 + l2;
      if (sr) el.appendChild(sr);
      this.logos.push(el);
    });
  }

  buildTicker() {
    const track = document.querySelector('.ticker-track');
    const parts = TAGLINE.map((s) => lettersSVG(s.toUpperCase(), 20, P.small)).join('');
    track.innerHTML = parts + parts; // two copies → seamless loop
  }

  /** Bob the logo on the beat (called every frame by main while menus are up). */
  beatLogo(k) {
    const q = Math.round(k * 20);
    if (q === this.lastQ) return;
    this.lastQ = q;
    const tf = LOGO_TF[q] || (LOGO_TF[q] = `translateY(${(-q * 0.35).toFixed(2)}px) scale(${(1 + q * 0.0018).toFixed(4)})`);
    for (const el of this.logos) el.style.transform = tf;
  }

  show(name) {
    this.current = name;
    for (const k in this.screens) this.screens[k].classList.toggle('active', k === name);
    this.hud.hidden = name !== 'stage';
    if (name === 'select') this.refreshCards();
    if (name === 'settings') this.syncSettings();
    const scr = this.screens[name];
    if (scr && name !== 'results' && name !== 'start') {
      const f = scr.querySelector('.btn.primary, .card:not(.locked), .btn');
      if (f) setTimeout(() => f.focus({ preventScroll: true }), 30);
    }
  }

  // ─── Settings ────────────────────────────────────────────────────────────────
  bindSettings() {
    const app = this.app;
    const vol = (key) => {
      const el = $('set-' + key);
      el.addEventListener('input', () => {
        setSetting(key, el.value / 100);
        this.syncRange(el, $('out-' + key), el.value + '%');
        app.applySettings();
      });
      el.addEventListener('change', () => app.audio.ready && app.audio.blip(app.audio.time, 660, 990, 0.06, 0.2));
    };
    vol('master'); vol('music'); vol('sfx');
    const off = $('set-offset');
    const setOff = (v) => {
      v = Math.max(-250, Math.min(250, Math.round(v)));
      setSetting('offsetMs', v);
      off.value = v;
      this.syncRange(off, $('out-offset'), (v > 0 ? '+' : '') + v + ' ms');
      app.applySettings();
    };
    off.addEventListener('input', () => setOff(+off.value));
    $('off-minus').addEventListener('click', () => setOff(settings().offsetMs - 5));
    $('off-plus').addEventListener('click', () => setOff(settings().offsetMs + 5));
    $('set-flash').addEventListener('change', (e) => { setSetting('reducedFlash', e.target.checked); app.applySettings(); });
    $('set-motion').addEventListener('change', (e) => { setSetting('reducedMotion', e.target.checked); app.applySettings(); });
  }

  syncRange(el, out, text) {
    const k = (el.value - el.min) / (el.max - el.min);
    el.style.setProperty('--fill', (k * 100).toFixed(1) + '%');
    setLetters(out, text, 20, P.label);
  }

  syncSettings() {
    const s = settings();
    for (const k of ['master', 'music', 'sfx']) {
      const el = $('set-' + k);
      el.value = Math.round(s[k] * 100);
      this.syncRange(el, $('out-' + k), el.value + '%');
    }
    const off = $('set-offset');
    off.value = s.offsetMs;
    this.syncRange(off, $('out-offset'), (s.offsetMs > 0 ? '+' : '') + s.offsetMs + ' ms');
    $('set-flash').checked = !!s.reducedFlash;
    $('set-motion').checked = !!s.reducedMotion;
  }

  // ─── Stage cards (tickets) ───────────────────────────────────────────────────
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
        `<span class="num">${lettersSVG(m.remix ? '+' : String(i + 1), 20, P.label)}</span>` +
        `<span class="art"><canvas width="${m.remix ? 960 : 480}" height="270" aria-hidden="true"></canvas><span class="lock" aria-hidden="true">${LOCK_SVG}</span></span>` +
        `<span class="perf"></span>` +
        `<span class="name">${lettersSVG(m.title.toUpperCase(), 20, { fill: m.color, outline: 1.2, shadow: 0.9 })}</span>` +
        `<span class="sub">${lettersSVG(m.hint.toUpperCase(), 20, P.small)}</span>` +
        `<span class="best"></span><span class="medal-slot"></span>`;
      card.addEventListener('click', () => { if (!card.classList.contains('locked')) this.app.playStage(Stage); });
      wrap.appendChild(card);
      const cv = card.querySelector('canvas');
      try { Stage.drawThumb(cv.getContext('2d'), cv.width, cv.height); } catch (e) { console.error(e); }
      this.cardEls.push({ card, Stage, index: i });
    });
    this.refreshCards();
  }

  refreshCards() {
    const prog = progress();
    for (const { card, Stage, index } of this.cardEls) {
      const m = Stage.meta;
      const unlocked = this.app.isUnlocked(Stage);
      card.classList.toggle('locked', !unlocked);
      card.setAttribute('aria-disabled', unlocked ? 'false' : 'true');
      card.querySelector('.lock').style.display = unlocked ? 'none' : '';
      const p = prog[m.id];
      const best = card.querySelector('.best');
      const medal = card.querySelector('.medal-slot');
      if (p && p.rank) {
        best.innerHTML = `<span class="rank-tag rank-${p.rank}">${lettersSVG(RANK_LABEL[p.rank].toUpperCase(), 20, P.label)}</span>` +
          lettersSVG(`BEST ${p.score.toLocaleString('en-US')}`, 20, P.small);
        const kind = p.rank === 'superb' ? 'gold' : p.rank === 'ok' ? 'silver' : '';
        medal.innerHTML = kind ? medalSVG(kind, p.flawless) : '';
      } else {
        const need = m.remix ? 'CLEAR ALL EIGHT TO OPEN' : `CLEAR STAGE ${index} TO OPEN`;
        best.innerHTML = lettersSVG(unlocked ? 'NOT PLAYED YET' : need, 20, { ...P.small, fill: '#8a7a92' });
        medal.innerHTML = '';
      }
      card.setAttribute('aria-label', `${m.title}. ${unlocked ? (p && p.rank ? 'Best: ' + RANK_LABEL[p.rank] : 'Not played') : 'Locked'}`);
    }
  }

  // ─── Results ─────────────────────────────────────────────────────────────────
  showResults(Stage, s, extra) {
    setLetters($('res-stage'), Stage.meta.title, 20, { ...P.label, fill: INK });
    const r = $('res-rank');
    r.className = 'stamp ' + s.rank;
    setLetters(r, RANK_LABEL[s.rank], 20, { fill: s.rank === 'tryagain' ? '#fff4e0' : INK, outline: s.rank === 'tryagain' ? 1.1 : 0, shadow: 0, weight: 2.6 });
    void r.offsetWidth;
    // bubble width in px → lettering units (13 px tall lines ≈ 0.97 px per unit)
    const narrow = window.innerHeight <= 560 ? 70 : 96;
    const bubblePx = Math.min(540, window.innerWidth - 32) - 40 - narrow - 34;
    this.setWrapped($('res-comment'), s.comment, Math.max(150, bubblePx * 1.02), P.small);
    // the stage's own character delivers the verdict
    const cv = $('res-mascot'), ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    try { Stage.drawMascot(ctx, 110, 210, 0.78, 0.15, 0, 0); } catch (e) { console.error(e); }
    setLetters($('res-score'), s.score.toLocaleString('en-US'), 20, { fill: '#ffd23f', outline: 1.2, shadow: 0.8 });
    setLetters($('res-acc'), s.accuracy.toFixed(1) + '%', 20, { fill: '#3ee0b5', outline: 1.2, shadow: 0.8 });
    setLetters($('res-p'), s.perfect, 20, P.label);
    setLetters($('res-g'), s.good, 20, P.label);
    setLetters($('res-m'), s.miss + (s.faults || 0), 20, P.label);
    setLetters($('res-combo'), s.maxCombo, 20, P.label);
    const msg = extra.unlocked ? `${extra.unlocked} is open!` : extra.newBest ? 'New best score!' : '';
    if (msg) setLetters($('res-unlock'), msg, 20, { fill: '#ff5fa2', outline: 1, shadow: 0.6 }); else $('res-unlock').innerHTML = '';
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

  /** lines: array of strings; first line is emphasised. */
  calibMessage(lines, showButtons, canSave = false) {
    const el = $('calib-msg');
    el.innerHTML = lines.map((l, i) => lettersSVG(l.toUpperCase(), 20, i === 0 ? P.label : P.small)).join('') +
      `<span class="sr">${lines.join(' ')}</span>`;
    $('calib-buttons').hidden = !showButtons;
    $('calib-save').disabled = !canSave;
  }

  setDebug(on) { this.debugEl.hidden = !on; }
  debugText(s) { this.debugEl.textContent = s; }
  cleared(id) { return cleared(id); }
}

const LOGO_TF = [];

// ─── Drawn icons (inline SVG, same ink + flat fill rules as the canvas art) ──────
const LOCK_SVG = `<svg viewBox="0 0 54 64" aria-hidden="true"><path d="M14 28 V18 A13 13 0 0 1 40 18 V28" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M14 28 V18 A13 13 0 0 1 40 18 V28" fill="none" stroke="#c9b8d6" stroke-width="4" stroke-linecap="round"/><rect x="5" y="27" width="44" height="33" rx="9" fill="#ffd23f" stroke="${INK}" stroke-width="3.5"/><path d="M27 38 V47" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><circle cx="27" cy="38" r="4.5" fill="${INK}"/></svg>`;

function medalSVG(kind, flawless) {
  const face = kind === 'gold' ? '#ffd23f' : '#dfe6f3';
  const rib = kind === 'gold' ? '#ff5fa2' : '#5cc8ff';
  let pts = '';
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2, r = i & 1 ? 21.5 : 25;
    pts += `${(29 + Math.cos(a) * r).toFixed(1)},${(28 + Math.sin(a) * r).toFixed(1)} `;
  }
  const label = kind === 'gold' ? 'S' : 'OK';
  const lt = lettersSVG(label, 20, { fill: INK, outline: 0, shadow: 0, weight: 2.6 });
  const w = kind === 'gold' ? 9 : 17;
  const inner = lt.replace('<svg ', `<svg x="${29 - w / 2 - 1.6}" y="19" `).replace(/width="[\d.]+" height="[\d.]+"/, `width="${w + 3.2}" height="16"`);
  const star = flawless ? `<path d="M48 4 L50.6 10 L57 10.6 L52.2 14.8 L53.6 21 L48 17.8 L42.4 21 L43.8 14.8 L39 10.6 L45.4 10 Z" fill="#ff5fa2" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>` : '';
  return `<svg class="medal ${kind}" viewBox="0 0 58 76" role="img" aria-label="${kind === 'gold' ? 'Superb' : 'OK'} medal${flawless ? ', no misses' : ''}">` +
    `<path d="M19 40 L11 72 L20 67 L26 74 L31 44 Z" fill="${rib}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
    `<path d="M39 40 L47 72 L38 67 L32 74 L27 44 Z" fill="${rib}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
    `<polygon points="${pts}" fill="${face}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
    `<circle cx="29" cy="28" r="15" fill="none" stroke="${INK}" stroke-width="2" opacity="0.3"/>` +
    inner + star + `</svg>`;
}
