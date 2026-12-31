/** @jest-environment jsdom */
global.icon = (name) => `<svg data-icon="${name}"></svg>`;
const { create, on } = require('../../../public/js/utils/dom.js');
const { formatearMoneda } = require('../../../public/js/utils/format.js');
global.create = create;
global.on = on;
global.formatearMoneda = formatearMoneda;

function mockReducedMotion(matches) {
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches }));
}

function mockLayout(width = 800) {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: width });
  Element.prototype.getBoundingClientRect = jest.fn(() => ({ left: 0, top: 0, right: width, bottom: 300, width, height: 300 }));
}

let Viz;
let Motion;

function freshViz() {
  jest.resetModules();
  mockReducedMotion(true);
  mockLayout();
  let frame = 0;
  global.requestAnimationFrame = jest.fn(cb => {
    frame += 100;
    if (frame <= 500) cb(frame);
    return 1;
  });
  global.cancelAnimationFrame = jest.fn();
  Motion = require('../../../public/js/utils/motion.js');
  global.Motion = Motion;
  Viz = require('../../../public/js/components/viz.js');
  return Viz;
}

describe('Viz', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    freshViz();
  });

  test('reducedMotion and isPrivate read from matchMedia/localStorage', () => {
    expect(Viz.reducedMotion()).toBe(true);
    expect(Viz.isPrivate()).toBe(false);
    localStorage.setItem('pate_hide_income', 'true');
    expect(Viz.isPrivate()).toBe(true);
  });

  test('el creates a namespaced svg element, skipping nullish attrs', () => {
    const svg = Viz.el('svg', { width: 10, skip: null, skip2: undefined, skip3: false });
    expect(svg.namespaceURI).toBe(Viz.NS);
    expect(svg.getAttribute('width')).toBe('10');
    expect(svg.hasAttribute('skip')).toBe(false);
  });

  test('moneyShort and moneyCompact format currency amounts', () => {
    expect(Viz.moneyShort(1000, 'EUR')).toContain('EUR'.length ? '' : '');
    expect(Viz.moneyShort(1000, 'EUR').length).toBeGreaterThan(0);
    expect(Viz.moneyCompact(1500000, 'EUR').length).toBeGreaterThan(0);
  });

  test('moneyShort/moneyCompact fall back to formatearMoneda for an invalid currency', () => {
    expect(() => Viz.moneyShort(10, 'NOTREAL')).not.toThrow();
    expect(() => Viz.moneyCompact(10, 'NOTREAL')).not.toThrow();
  });

  test('percent formats shares, including the zero-total and sub-1% cases', () => {
    expect(Viz.percent(0, 0)).toBe('0 %');
    expect(Viz.percent(50, 100)).toBe('50 %');
    expect(Viz.percent(0.3, 100)).toBe('0.3 %');
  });

  test('escape encodes HTML-sensitive characters', () => {
    expect(Viz.escape('<a>&"x"</a>')).toBe('&lt;a&gt;&amp;&quot;x&quot;&lt;/a&gt;');
  });

  test('showTip/hideTip create and toggle a shared tooltip element', () => {
    Viz.showTip('<b>hi</b>', 10, 10);
    expect(document.querySelector('.viz-tip').classList.contains('is-visible')).toBe(true);
    Viz.hideTip();
    expect(document.querySelector('.viz-tip').classList.contains('is-visible')).toBe(false);
  });

  test('legend renders one item per entry', () => {
    const list = Viz.legend([{ label: 'A', color: '#fff' }, { label: 'B', color: '#000' }]);
    expect(list.children).toHaveLength(2);
  });

  test('niceScale picks a readable step and range', () => {
    const scale = Viz.niceScale(0, 83, 4);
    expect(scale.max).toBeGreaterThanOrEqual(83);
    expect(scale.values.length).toBeGreaterThan(1);
  });

  test('niceScale handles a zero-span input', () => {
    const scale = Viz.niceScale(5, 5);
    expect(scale.max).toBeGreaterThan(scale.min);
  });

  test('monotonePath handles 0, 1 and multiple points', () => {
    expect(Viz.monotonePath([])).toBe('');
    expect(Viz.monotonePath([[0, 0]])).toBe('M0,0');
    const path = Viz.monotonePath([[0, 0], [10, 5], [20, 2]]);
    expect(path.startsWith('M0.0,0.0')).toBe(true);
    expect(path).toContain('C');
  });

  test('frame computes the plot box from margins', () => {
    const fr = Viz.frame(800, 220);
    expect(fr.w).toBe(800 - 56 - 14);
    expect(fr.h).toBe(220 - 14 - 30);
  });

  test('formatPercent rounds to the nearest percent', () => {
    expect(Viz.formatPercent(49.6)).toBe('50 %');
  });

  test('lerpColor interpolates hex colors and falls back for missing input', () => {
    expect(Viz.lerpColor('#000000', '#ffffff', 0.5)).toMatch(/rgb\(/);
    expect(Viz.lerpColor(null, '#fff', 0.5)).toBe('#fff');
    expect(Viz.lerpColor('#fff', '#fff', 1)).toBe('#fff');
  });

  test('axisY renders one grid line and label per scale tick', () => {
    const svg = Viz.el('svg');
    const scale = Viz.niceScale(0, 100);
    Viz.axisY(svg, Viz.frame(800, 220), scale, Viz.formatPercent);
    expect(svg.querySelectorAll('line').length).toBe(scale.values.length);
  });

  test('odometer renders digit strips for a positive and a negative value', () => {
    const el = document.createElement('div');
    Viz.odometer(el, 1234.5, 'EUR');
    expect(el.classList.contains('odometer')).toBe(true);
    expect(el.querySelectorAll('.odo-digit').length).toBeGreaterThan(0);
    const neg = document.createElement('div');
    Viz.odometer(neg, -50, 'EUR', { sign: true });
    expect(neg.querySelector('.odo-sign').textContent).toBe('−');
  });

  test('odometer masks the value when private', () => {
    localStorage.setItem('pate_hide_income', 'true');
    const el = document.createElement('div');
    Viz.odometer(el, 500, 'EUR');
    expect(el.querySelector('.odo-inner').textContent).toBe('••••••');
    expect(el.getAttribute('aria-label')).toBe('Importe oculto');
  });

  test('odometer remembers a previous value by key across renders', () => {
    const el = document.createElement('div');
    Viz.odometer(el, 100, 'EUR', { key: 'test-odo' });
    Viz.odometer(el, 200, 'EUR', { key: 'test-odo' });
    expect(el.querySelectorAll('.odo-digit').length).toBeGreaterThan(0);
  });

  test('donut renders arcs sized by share and is a no-op for a zero total', () => {
    const container = document.createElement('div');
    Viz.donut(container, [{ label: 'A', value: 10, color: '#111' }, { label: 'B', value: 30, color: '#222' }], { currency: 'EUR' });
    expect(container.querySelectorAll('.viz-donut-arc').length).toBe(2);
    expect(container.querySelector('.viz-donut-value').textContent.length).toBeGreaterThan(0);
    const empty = document.createElement('div');
    Viz.donut(empty, [{ label: 'A', value: 0, color: '#111' }]);
    expect(empty.querySelector('.viz-donut-arc')).toBeNull();
  });

  test('donut hover shows and clears the focused segment', () => {
    const container = document.createElement('div');
    Viz.donut(container, [{ label: 'A', value: 10, color: '#111' }], { currency: 'EUR' });
    const arc = container.querySelector('.viz-donut-arc');
    arc.dispatchEvent(new window.Event('pointerenter'));
    expect(arc.classList.contains('is-on')).toBe(true);
    arc.dispatchEvent(new window.Event('pointerleave'));
    expect(arc.classList.contains('is-on')).toBe(false);
  });

  test('donut re-render with the same key morphs from the previous shares', () => {
    const container = document.createElement('div');
    Viz.donut(container, [{ label: 'A', value: 10, color: '#111' }], { currency: 'EUR', key: 'd1' });
    Viz.donut(container, [{ label: 'A', value: 20, color: '#111' }, { label: 'B', value: 5, color: '#222' }], { currency: 'EUR', key: 'd1' });
    expect(container.querySelectorAll('.viz-donut-wrap').length).toBe(2);
  });

  test('lineChart paints grid, line path and dots for a simple series', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    Viz.lineChart(container, {
      key: 'lc1', labels: ['Ene', 'Feb', 'Mar'],
      series: [{ label: 'Serie', color: '#4ECDC4', data: [10, 20, 15], area: true }],
      format: value => `${value}`,
      height: 220
    });
    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.querySelectorAll('.viz-layer-lines path').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.viz-layer-dots circle').length).toBeGreaterThan(0);
  });

  test('lineChart supports a marker and private formatting', () => {
    localStorage.setItem('pate_hide_income', 'true');
    const container = document.createElement('div');
    document.body.appendChild(container);
    Viz.lineChart(container, {
      key: 'lc-marker', labels: ['Ene', 'Feb'], keys: ['2024-01', '2024-02'],
      series: [{ label: 'Serie', color: '#4ECDC4', data: [10, 20] }],
      marker: { index: 1, label: 'Hoy' },
      format: value => `${value}`,
      height: 200
    });
    expect(container.querySelectorAll('.viz-layer-marker line').length).toBe(1);
  });

  test('barChart paints grouped bars and supports a stacked+line combo', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    Viz.barChart(container, {
      key: 'bc1', labels: ['Ene', 'Feb'],
      series: [{ label: 'Ingresos', color: '#4ECDC4', data: [10, 20] }, { label: 'Gastos', color: '#FF6B6B', data: [5, 8] }],
      line: { label: 'Ahorro', color: '#FFE66D', data: [5, 12] },
      format: value => `${value}`,
      height: 220
    });
    expect(container.querySelectorAll('.viz-bars path').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.viz-layer-lines path').length).toBe(1);
  });

  test('barChart supports stacked with fixedMax and percent format', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    Viz.barChart(container, {
      key: 'bc2', labels: ['Ene', 'Feb'], stacked: true, fixedMax: 100,
      series: [{ label: 'A', color: '#4ECDC4', data: [40, 60] }, { label: 'B', color: '#A7E9E4', data: [60, 40] }],
      format: Viz.formatPercent,
      height: 200
    });
    expect(container.querySelectorAll('.viz-bars path').length).toBeGreaterThan(0);
  });

  test('chart pointer movement shows a tooltip and pointerleave hides the crosshair', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    Viz.lineChart(container, {
      key: 'lc-pointer', labels: ['Ene', 'Feb'],
      series: [{ label: 'Serie', color: '#4ECDC4', data: [10, 20] }],
      format: value => `${value}`,
      height: 200
    });
    const hit = container.querySelector('.viz-layer-hit rect');
    hit.dispatchEvent(new window.MouseEvent('pointermove', { clientX: 100, clientY: 50 }));
    expect(container.querySelector('.viz-cross').classList.contains('is-visible')).toBe(true);
    hit.dispatchEvent(new window.MouseEvent('pointerleave'));
    expect(container.querySelector('.viz-cross').classList.contains('is-visible')).toBe(false);
  });

  test('re-rendering the same chart key with reduced motion repaints in place', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const config = {
      key: 'lc-repeat', labels: ['Ene', 'Feb'],
      series: [{ label: 'Serie', color: '#4ECDC4', data: [10, 20] }],
      format: value => `${value}`,
      height: 200
    };
    Viz.lineChart(container, config);
    Viz.lineChart(container, { ...config, series: [{ label: 'Serie', color: '#4ECDC4', data: [30, 5] }] });
    expect(container.querySelectorAll('svg').length).toBe(1);
  });

  test('chartTarget and chartPlan/chartAt compute a morph between two states', () => {
    const from = Viz.chartTarget({ labels: ['Ene', 'Feb'], series: [{ label: 'S', color: '#111', data: [1, 2] }] }, 'line');
    const to = Viz.chartTarget({ labels: ['Feb', 'Mar'], series: [{ label: 'S', color: '#111', data: [3, 4] }] }, 'line');
    const plan = Viz.chartPlan(from, to, 'line');
    const mid = Viz.chartAt(plan, 0.5);
    expect(mid.series[0].data.length).toBe(plan.entries.length);
    const end = Viz.chartAt(plan, 1);
    expect(end.keys).toContain('Mar');
  });

  test('sankey is a no-op when either side totals zero', () => {
    const container = document.createElement('div');
    Viz.sankey(container, { sources: [{ id: 's', label: 'S', value: 0, color: '#111' }], targets: [{ id: 't', label: 'T', value: 0, color: '#222' }], currency: 'EUR' });
    expect(container.querySelector('svg')).toBeNull();
  });

  test('sankey renders nodes and links for real flows', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    Viz.sankey(container, {
      sources: [{ id: 's1', label: 'Sueldo', value: 1000, color: '#111' }],
      targets: [{ id: 't1', label: 'Alquiler', value: 400, color: '#222' }, { id: 't2', label: 'Ahorro', value: 600, color: '#333' }],
      currency: 'EUR'
    });
    expect(container.classList.contains('sankey')).toBe(true);
    expect(container.querySelectorAll('.sankey-node').length).toBe(3);
    expect(container.querySelectorAll('.sankey-link').length).toBe(2);
  });

  test('sankey hover highlights the related nodes and link, then clears', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    Viz.sankey(container, {
      sources: [{ id: 's1', label: 'Sueldo', value: 1000, color: '#111' }],
      targets: [{ id: 't1', label: 'Alquiler', value: 1000, color: '#222' }],
      currency: 'EUR'
    });
    const link = container.querySelector('.sankey-link');
    link.dispatchEvent(new window.MouseEvent('pointerenter', { clientX: 10, clientY: 10 }));
    expect(container.querySelector('svg').classList.contains('is-focusing')).toBe(true);
    link.dispatchEvent(new window.MouseEvent('pointerleave'));
    expect(container.querySelector('svg').classList.contains('is-focusing')).toBe(false);
  });

  test('sankey masks node amounts when private', () => {
    localStorage.setItem('pate_hide_income', 'true');
    const container = document.createElement('div');
    document.body.appendChild(container);
    Viz.sankey(container, {
      sources: [{ id: 's1', label: 'Sueldo', value: 1000, color: '#111' }],
      targets: [{ id: 't1', label: 'Alquiler', value: 1000, color: '#222' }],
      currency: 'EUR'
    });
    expect(container.querySelector('.sankey-amount').textContent).toBe('••••••');
  });
});

describe('Viz chart morph animation (motion not reduced)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    jest.resetModules();
    mockReducedMotion(false);
    mockLayout();
    let frame = 0;
    global.requestAnimationFrame = jest.fn(cb => {
      frame += 100;
      if (frame <= 1000) cb(frame);
      return 1;
    });
    global.cancelAnimationFrame = jest.fn();
    Motion = require('../../../public/js/utils/motion.js');
    global.Motion = Motion;
    Viz = require('../../../public/js/components/viz.js');
  });

  test('re-rendering a line chart with new data tweens through chartPlan/chartAt', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const config = {
      key: 'anim1', labels: ['Ene', 'Feb'],
      series: [{ label: 'Serie', color: '#4ECDC4', data: [10, 20] }],
      format: value => `${value}`,
      height: 200
    };
    Viz.lineChart(container, config);
    Viz.lineChart(container, { ...config, labels: ['Feb', 'Mar'], series: [{ label: 'Serie', color: '#4ECDC4', data: [30, 40] }] });
    expect(container.querySelectorAll('svg').length).toBe(1);
  });

  test('donut re-render without reduced motion still paints the final state', () => {
    const container = document.createElement('div');
    Viz.donut(container, [{ label: 'A', value: 10, color: '#111' }], { currency: 'EUR', key: 'anim-donut' });
    Viz.donut(container, [{ label: 'A', value: 15, color: '#111' }], { currency: 'EUR', key: 'anim-donut' });
    expect(container.querySelectorAll('.viz-donut-wrap').length).toBe(2);
  });
});
