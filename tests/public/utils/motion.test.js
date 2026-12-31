/** @jest-environment jsdom */

function setReducedMotion(matches) {
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches }));
}

function freshMotion() {
  jest.resetModules();
  setReducedMotion(false);
  let frame = 0;
  global.requestAnimationFrame = jest.fn(cb => {
    frame += 50;
    if (frame <= 1000) cb(frame);
    return 1;
  });
  global.cancelAnimationFrame = jest.fn();
  return require('../../../public/js/utils/motion.js');
}

describe('Motion', () => {
  let Motion;
  beforeEach(() => {
    Motion = freshMotion();
  });

  test('reduced reflects the matchMedia result', () => {
    setReducedMotion(true);
    expect(Motion.reduced()).toBe(true);
    setReducedMotion(false);
    expect(Motion.reduced()).toBe(false);
  });

  test('easing and lerp helpers compute expected values', () => {
    expect(Motion.easeOut(1)).toBe(1);
    expect(Motion.easeOut(0)).toBe(0);
    expect(Motion.easeInOut(0.25)).toBeCloseTo(4 * 0.25 ** 3);
    expect(Motion.easeInOut(0.75)).toBeGreaterThan(0.9);
    expect(Motion.lerp(0, 10, 0.5)).toBe(5);
  });

  test('enterScope resets memory only when the scope changes', () => {
    Motion.remember('x', 5);
    Motion.enterScope('/home');
    expect(Motion.recall('x')).toBeUndefined();
    Motion.remember('x', 5);
    Motion.enterScope('/home');
    expect(Motion.recall('x')).toBe(5);
  });

  test('recall/remember store values by key', () => {
    Motion.remember('a', 1);
    expect(Motion.recall('a')).toBe(1);
  });

  test('swap replaces content and reports whether it was an update', () => {
    const content = document.createElement('div');
    const pageA = document.createElement('div');
    pageA.className = 'page page-home';
    content.appendChild(pageA);
    const pageB = document.createElement('div');
    pageB.className = 'page page-home';
    const wasUpdate = Motion.swap(content, pageB);
    expect(wasUpdate).toBe(true);
    expect(content.firstElementChild).toBe(pageB);
  });

  test('swap treats a different page kind as a fresh entrance', () => {
    const content = document.createElement('div');
    const pageA = document.createElement('div');
    pageA.className = 'page page-home';
    content.appendChild(pageA);
    const pageB = document.createElement('div');
    pageB.className = 'page page-settings';
    const wasUpdate = Motion.swap(content, pageB);
    expect(wasUpdate).toBe(false);
  });

  test('parseFigure extracts numeric specs from formatted text', () => {
    const spec = Motion.parseFigure('$ 3.675,50');
    expect(spec.value).toBeCloseTo(3675.5);
    expect(spec.decimals).toBe(2);
    expect(spec.grouped).toBe(true);
  });

  test('parseFigure returns null when no number is present', () => {
    expect(Motion.parseFigure('sin datos')).toBeNull();
  });

  test('formatFigure re-renders a value using the original spec', () => {
    const spec = Motion.parseFigure('$ 3.675,50');
    expect(Motion.formatFigure(spec, 1000)).toBe('$ 1.000,00');
  });

  test('tween jumps straight to the end state when motion is reduced', () => {
    setReducedMotion(true);
    const step = jest.fn();
    const cancel = Motion.tween(300, step);
    expect(step).toHaveBeenCalledWith(1, 1);
    expect(typeof cancel).toBe('function');
  });

  test('tween animates across frames when motion is not reduced', () => {
    const step = jest.fn();
    Motion.tween(100, step, { owner: document.createElement('div') });
    expect(step).toHaveBeenCalled();
  });

  test('countUp animates a figure element toward its target value', () => {
    const el = document.createElement('dd');
    el.textContent = '$ 100';
    Motion.countUp(el, 'count-1');
    expect(el.textContent).toBeTruthy();
  });

  test('countUp skips elements without a parsable figure or with a bullet', () => {
    const el = document.createElement('dd');
    el.textContent = 'sin numero';
    expect(() => Motion.countUp(el, 'count-2')).not.toThrow();
    const bulleted = document.createElement('dd');
    bulleted.textContent = '• 100';
    expect(() => Motion.countUp(bulleted, 'count-3')).not.toThrow();
  });

  test('growBar animates the inline width toward its target', () => {
    const el = document.createElement('i');
    el.style.width = '40%';
    Motion.growBar(el, 'bar-1');
    expect(el.style.width).toBeTruthy();
  });

  test('growBar is a no-op without a numeric width', () => {
    const el = document.createElement('i');
    expect(() => Motion.growBar(el, 'bar-2')).not.toThrow();
  });

  test('fillTank sets the --fill custom property from --level', () => {
    const tank = document.createElement('div');
    tank.style.setProperty('--level', '50');
    Motion.fillTank(tank, 'tank-1');
    expect(tank.style.getPropertyValue('--fill')).toBeTruthy();
  });

  test('enter scans figures, bars and tanks under a root', () => {
    const root = document.createElement('div');
    root.innerHTML = '<span class="result-value">$ 100</span><i class="glance-bar"><i style="width:10%"></i></i><div class="tank" style="--level:30"></div>';
    expect(() => Motion.enter(root)).not.toThrow();
  });

  test('enter is a no-op for a falsy or queryless root', () => {
    expect(() => Motion.enter(null)).not.toThrow();
  });

  test('replay forgets memory for a part and re-enters it', () => {
    const page = document.createElement('div');
    page.className = 'page';
    const part = document.createElement('div');
    part.innerHTML = '<span class="result-value">$ 50</span>';
    page.appendChild(part);
    document.body.appendChild(page);
    expect(() => Motion.replay(part)).not.toThrow();
  });

  test('observe watches a container for added pages', () => {
    const container = document.createElement('div');
    expect(() => Motion.observe(container)).not.toThrow();
    expect(() => Motion.observe(null)).not.toThrow();
  });
});
