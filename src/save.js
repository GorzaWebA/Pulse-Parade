// Pulse Parade — persistence in localStorage (settings, calibration, progress).
// Every access is wrapped: private browsing / disabled storage must never break the game.

const KEY = 'pulseparade.v1';

const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function defaults() {
  return {
    settings: {
      master: 0.8,
      music: 0.8,
      sfx: 0.9,
      offsetMs: 0,
      reducedFlash: false,
      reducedMotion: prefersReducedMotion(),
      calibrated: false,
    },
    // progress[stageId] = { rank, score, accuracy, flawless, plays }
    progress: {},
  };
}

let data = load();

function load() {
  const d = defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      Object.assign(d.settings, p.settings || {});
      Object.assign(d.progress, p.progress || {});
    }
  } catch (e) { /* storage unavailable */ }
  return d;
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
}

export const settings = () => data.settings;
export const progress = () => data.progress;

export function setSetting(k, v) { data.settings[k] = v; save(); }

/** Record a finished stage. Keeps the best of each field. Returns {newBest}. */
export function recordResult(id, stats) {
  const p = data.progress[id] || (data.progress[id] = { rank: null, score: 0, accuracy: 0, flawless: false, plays: 0 });
  const order = ['tryagain', 'ok', 'superb'];
  const newBest = stats.score > p.score;
  p.plays++;
  if (!p.rank || order.indexOf(stats.rank) > order.indexOf(p.rank)) p.rank = stats.rank;
  p.score = Math.max(p.score, stats.score);
  p.accuracy = Math.max(p.accuracy, Math.round(stats.accuracy * 10) / 10);
  p.flawless = p.flawless || (stats.flawless && stats.rank !== 'tryagain');
  save();
  return { newBest };
}

export const cleared = (id) => {
  const p = data.progress[id];
  return !!(p && (p.rank === 'ok' || p.rank === 'superb'));
};

export function resetProgress() { data.progress = {}; save(); }
