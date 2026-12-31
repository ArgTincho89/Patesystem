// Shared motion layer.
// - Entrance: every figure, bar, tank and chart starts at zero when a section is opened.
// - Continuity: when the same section re-renders (month, filter, category), values tween
//   from what was on screen before to the new values instead of restarting.
// - Reduced motion: final state, no animation.
const Motion = {
  scope: null,
  memory: new Map(),
  ENTER_MS: 1100,
  CHANGE_MS: 650,

  reduced() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  },

  easeOut(t) {
    return 1 - Math.pow(1 - t, 3);
  },

  easeInOut(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  },

  lerp(a, b, t) {
    return a + (b - a) * t;
  },

  // Called by the router: a new section forgets the previous one, so it enters from zero.
  enterScope(path) {
    if (path === this.scope) return;
    this.scope = path;
    this.memory.clear();
    if (typeof Viz !== 'undefined') Viz.charts.clear();
  },

  // Swaps a freshly rendered page in. When it replaces the same page (month,
  // period or filter change) it is an update, not an entrance: no page-in
  // animation, no replayed CSS entrances, focus stays on the equivalent control.
  swap(content, page) {
    const old = content.firstElementChild;
    const kind = node => [...node.classList].find(name => name.startsWith('page-'));
    const update = !!(old && old.classList.contains('page') && !old.classList.contains('is-loading') && kind(old) === kind(page));
    let focusIndex = -1;
    const focusables = root => [...root.querySelectorAll('button, a[href], input, select, textarea, [tabindex]')];
    if (update) {
      page.classList.add('is-update');
      if (old.contains(document.activeElement)) focusIndex = focusables(old).indexOf(document.activeElement);
    }
    content.replaceChildren(page);
    if (focusIndex >= 0) focusables(page)[focusIndex]?.focus({ preventScroll: true });
    if (update && page.getAnimations) {
      // CSS entrances of the new nodes jump to their end state; endless ambient loops keep running.
      page.getAnimations({ subtree: true }).forEach(animation => {
        if (animation.effect?.getTiming().iterations !== Infinity) animation.finish();
      });
      if (!this.reduced()) page.querySelectorAll('.sankey-svg').forEach(svg => svg.animate([{ opacity: 0.55 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' }));
    }
    return update;
  },

  recall(key) {
    return this.memory.get(key);
  },

  remember(key, value) {
    this.memory.set(key, value);
  },

  // One shared requestAnimationFrame loop drives every tween in the app.
  active: new Set(),
  raf: 0,

  loop(now) {
    this.raf = 0;
    this.active.forEach(job => {
      // Work for nodes that were swapped out is dropped.
      if (job.owner instanceof Element && !job.owner.isConnected) {
        this.active.delete(job);
        return;
      }
      if (job.start === null) job.start = now + job.delay;
      const raw = Math.max(0, Math.min(1, (now - job.start) / job.duration));
      job.step(job.ease(raw), raw);
      if (raw >= 1) {
        this.active.delete(job);
        if (job.owner && job.owner._motionJob === job) job.owner._motionJob = null;
      }
    });
    if (this.active.size) this.raf = requestAnimationFrame(time => this.loop(time));
  },

  // step(eased, raw) runs on every shared frame; returns a cancel function.
  // A new tween on the same owner cancels the previous one, so rapid changes
  // continue from whatever the owner is showing right now.
  tween(duration, step, { ease = this.easeOut.bind(this), delay = 0, owner = null } = {}) {
    if (owner && owner._motionJob) this.active.delete(owner._motionJob);
    if (this.reduced() || duration <= 0) {
      step(1, 1);
      return () => {};
    }
    const job = { duration, step, ease, delay, owner, start: null };
    if (owner) owner._motionJob = job;
    step(0, 0);
    this.active.add(job);
    if (!this.raf) this.raf = requestAnimationFrame(time => this.loop(time));
    return () => this.active.delete(job);
  },

  // ---------------------------------------------------------------------------
  // Numbers inside already formatted text ("$ 3.675.000", "45 %", "US$ 6.020,50").
  parseFigure(text) {
    const match = /-?\d{1,3}(?:[.   ]\d{3})+(?:,\d+)?|-?\d+(?:,\d+)?/.exec(text);
    if (!match) return null;
    const token = match[0];
    const decimalMatch = /,(\d+)$/.exec(token);
    const decimals = decimalMatch ? decimalMatch[1].length : 0;
    const groupChar = (/\d([.   ])\d{3}/.exec(token) || [])[1] || '.';
    const value = Number(token.replace(/[.   ]/g, '').replace(',', '.'));
    if (!Number.isFinite(value)) return null;
    return { value, decimals, groupChar, before: text.slice(0, match.index), after: text.slice(match.index + token.length), grouped: /[.   ]/.test(token) };
  },

  formatFigure(spec, value) {
    const negative = value < 0;
    const fixed = Math.abs(value).toFixed(spec.decimals);
    let [integer, fraction] = fixed.split('.');
    if (spec.grouped || integer.length > 3) integer = integer.replace(/\B(?=(\d{3})+(?!\d))/g, spec.groupChar);
    return `${spec.before}${negative ? '-' : ''}${integer}${fraction ? `,${fraction}` : ''}${spec.after}`;
  },

  countUp(element, key, { delay = 0 } = {}) {
    const text = element.textContent;
    const spec = this.parseFigure(text);
    if (!spec || text.includes('•')) return;
    const previous = this.recall(key);
    const from = typeof previous === 'number' ? previous : 0;
    this.remember(key, from);
    if (from === spec.value) return;
    const duration = typeof previous === 'number' ? this.CHANGE_MS : this.ENTER_MS;
    this.tween(duration, t => {
      const value = this.lerp(from, spec.value, t);
      this.remember(key, value);
      element.textContent = t >= 1 ? text : this.formatFigure(spec, value);
    }, { delay, owner: element });
  },

  // ---------------------------------------------------------------------------
  // Horizontal bars whose inline width is the target ("<i style='width: 45%'>").
  growBar(element, key, { delay = 0 } = {}) {
    const target = parseFloat(element.style.width);
    if (!Number.isFinite(target)) return;
    const previous = this.recall(key);
    const from = typeof previous === 'number' ? previous : 0;
    this.remember(key, from);
    const duration = typeof previous === 'number' ? this.CHANGE_MS : this.ENTER_MS;
    this.tween(duration, t => {
      const value = this.lerp(from, target, t);
      this.remember(key, value);
      element.style.width = `${value}%`;
    }, { delay, owner: element });
  },

  // Goal tanks: the liquid level lives in --level; --fill is what is drawn.
  fillTank(tank, key, { delay = 0 } = {}) {
    const target = parseFloat(tank.style.getPropertyValue('--level')) || 0;
    const previous = this.recall(key);
    this.remember(key, target);
    const from = typeof previous === 'number' ? previous : 0;
    const duration = typeof previous === 'number' ? this.CHANGE_MS : this.ENTER_MS + 500;
    this.tween(duration, t => {
      tank.style.setProperty('--fill', this.lerp(from, target, t).toFixed(4));
    }, { delay, owner: tank, ease: t => 1 - Math.pow(1 - t, 4) });
  },

  FIGURES: '.result-value, .flow-metric dd, .tank-pct > span, .glance-pct, .bk-amount, .bk-pct, .split-amount, .split-pct, .profile-stat-value, [data-count]',
  BARS: '.glance-bar > i, .bk-bar > i, .result-bar > i, .split-bar > i, [data-grow]',

  // Animates everything recognised inside a freshly rendered page.
  enter(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll(this.FIGURES).forEach((element, index) => {
      this.countUp(element, `fig:${element.className}:${index}`, { delay: Math.min(index, 10) * 35 });
    });
    root.querySelectorAll(this.BARS).forEach((element, index) => {
      this.growBar(element, `bar:${element.parentElement?.className}:${index}`, { delay: Math.min(index, 14) * 45 });
    });
    root.querySelectorAll('.tank').forEach((tank, index) => {
      this.fillTank(tank, `tank:${index}`, { delay: index * 120 });
    });
  },

  // Replays the entrance of one part of a page (a tab that was just opened):
  // its figures and bars forget their last values and count up again.
  replay(part) {
    const root = part.closest('.page') || part;
    root.querySelectorAll(this.FIGURES).forEach((element, index) => {
      if (part.contains(element)) this.memory.delete(`fig:${element.className}:${index}`);
    });
    root.querySelectorAll(this.BARS).forEach((element, index) => {
      if (part.contains(element)) this.memory.delete(`bar:${element.parentElement?.className}:${index}`);
    });
    this.enter(root);
  },

  // Watches the page container: any page swapped in gets the treatment automatically.
  observe(container) {
    if (!container || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(records => {
      records.forEach(record => record.addedNodes.forEach(node => {
        if (node.nodeType === 1 && !node.classList.contains('is-loading')) this.enter(node);
      }));
    });
    observer.observe(container, { childList: true });
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Motion;
}
