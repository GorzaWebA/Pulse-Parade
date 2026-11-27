// Pulse Parade — unified one-button input.
//
// Space / Enter / mouse / touch all become the same two events:
//     press(time, raw)   release(time, raw)
// where  raw  = heard audio time at the moment of the physical event (from e.timeStamp)
// and    time = raw − calibratedOffset   (what the judge compares with note times).
//
// Using e.timeStamp instead of "now" matters: the event may be delivered a frame later
// than it happened, and the timestamp is what the player actually did.
// Release fires only when every finger/key is up (needed for the hold mechanic).

export class Input {
  constructor(audio) {
    this.audio = audio;
    this.offset = 0;          // seconds, from calibration / settings
    this.enabled = false;     // gameplay input active?
    this.handler = null;      // (kind, time, raw) => void
    this.onKey = null;        // (code, e) => void   for Esc / D / P shortcuts
    this.onAnyGesture = null; // first-gesture hook (audio unlock / resume)
    this.pointers = new Set();
    this.keys = new Set();
    this.lastRaw = 0;
    this.lastKind = '';
  }

  attach() {
    const opts = { passive: false };
    window.addEventListener('keydown', (e) => this.keydown(e), opts);
    window.addEventListener('keyup', (e) => this.keyup(e), opts);
    window.addEventListener('pointerdown', (e) => this.pdown(e), opts);
    window.addEventListener('pointerup', (e) => this.pup(e), opts);
    window.addEventListener('pointercancel', (e) => this.pup(e), opts);
    // Kill scrolling, rubber-banding, double-tap zoom, long-press menus during play.
    const block = (e) => { if (this.enabled && !isUi(e.target)) e.preventDefault(); };
    document.addEventListener('touchstart', block, opts);
    document.addEventListener('touchmove', (e) => { if (this.enabled) e.preventDefault(); }, opts);
    document.addEventListener('touchend', block, opts);
    document.addEventListener('dblclick', (e) => e.preventDefault(), opts);
    document.addEventListener('gesturestart', (e) => e.preventDefault(), opts);
    document.addEventListener('contextmenu', (e) => { if (this.enabled || e.target.tagName === 'CANVAS') e.preventDefault(); }, opts);
  }

  /** Event timestamp on the performance.now() clock, sanity-checked. */
  stamp(e) {
    const now = performance.now();
    const ts = e.timeStamp;
    // Very old engines stamp events with epoch time; fall back to "now" then.
    return ts > 0 && ts <= now + 5 && now - ts < 1000 ? ts : now;
  }

  emit(kind, e) {
    const raw = this.audio.heardAt(this.stamp(e));
    this.lastRaw = raw;
    this.lastKind = kind;
    if (this.handler) this.handler(kind, raw - this.offset, raw);
  }

  /** Inject a synthetic input at an exact heard time (autoplay / tests). */
  inject(kind, raw) {
    this.lastRaw = raw;
    if (this.handler) this.handler(kind, raw - this.offset, raw);
  }

  held() { return this.pointers.size + this.keys.size; }

  keydown(e) {
    if (this.onAnyGesture) this.onAnyGesture(e);
    const code = e.code || e.key;
    const isHit = code === 'Space' || code === 'Enter' || code === 'NumpadEnter' || e.key === ' ' || e.key === 'Enter';
    if (isHit && this.enabled) {
      e.preventDefault();
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      if (e.repeat || this.keys.has(code)) return;
      this.keys.add(code);
      this.emit('press', e);
      return;
    }
    if (this.onKey && !e.repeat) this.onKey(code, e);
  }

  keyup(e) {
    const code = e.code || e.key;
    if (!this.keys.has(code)) return;
    this.keys.delete(code);
    if (this.enabled) {
      e.preventDefault();
      if (this.held() === 0) this.emit('release', e);
    }
  }

  pdown(e) {
    if (this.onAnyGesture) this.onAnyGesture(e);
    if (!this.enabled || isUi(e.target)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    this.pointers.add(e.pointerId);
    try { e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    this.emit('press', e);
  }

  pup(e) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    if (this.enabled && this.held() === 0) this.emit('release', e);
  }

  /** Forget held keys/pointers (on pause or scene change). */
  reset() { this.pointers.clear(); this.keys.clear(); }
}

function isUi(el) {
  return !!(el && el.closest && el.closest('button, input, label, a, select, [data-ui]'));
}
