/** @jest-environment jsdom */
global.icon = (name) => `<svg data-icon="${name}"></svg>`;
const { $, $$, create, on } = require('../../../public/js/utils/dom.js');
const { categoryIconName } = require('../../../public/js/utils/icons.js');
const { getCurrentMonth, formatearMoneda } = require('../../../public/js/utils/format.js');
global.$ = $;
global.$$ = $$;
global.create = create;
global.on = on;
global.categoryIconName = categoryIconName;
global.getCurrentMonth = getCurrentMonth;
global.formatearMoneda = formatearMoneda;
global.createMonthSelector = jest.fn(() => create('div', { className: 'month-selector-stub' }));

global.App = { isDesktop: jest.fn(() => false) };
global.Router = { navigate: jest.fn() };
global.Motion = { swap: jest.fn((content, page) => content.replaceChildren(page)) };
global.Viz = {
  isPrivate: jest.fn(() => false),
  percent: jest.fn(() => '10 %'),
  donut: jest.fn(),
  legend: jest.fn(() => document.createElement('ul')),
  lineChart: jest.fn(),
  moneyCompact: jest.fn(value => `$${value}`)
};
global.HomePage = {
  errorState: jest.fn(message => create('div', { className: 'error-state', textContent: message })),
  money: jest.fn(value => `$${Number(value).toFixed(2)}`),
  renderCalendar: jest.fn(() => create('div', { className: 'calendar-stub' })),
  renderGoalsGlance: jest.fn(() => null)
};
global.API = {
  summary: { get: jest.fn(), burnRate: jest.fn() },
  categories: { list: jest.fn() },
  transactions: { list: jest.fn() }
};

const SummaryPage = require('../../../public/js/pages/summary.js');

function baseSummary(overrides = {}) {
  return {
    activeCurrency: 'EUR',
    ingresos: 1000,
    ingresosA: 600,
    ingresosB: 400,
    gastosNetos: 400,
    ahorro: 600,
    fijos: 200,
    variables: 200,
    ivaAcumulado: 10,
    porCategoria: [{ categoryId: 'c1', nombre: 'Comida', neto: 300, color: '#111', children: [{ categoryId: 'c1a', nombre: 'Super', neto: 200 }, { categoryId: 'c1b', nombre: 'Restaurant', neto: 100 }] }],
    ...overrides
  };
}

describe('SummaryPage', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="page-content"></div>';
    jest.clearAllMocks();
    SummaryPage.currentMonth = null;
    localStorage.clear();
    API.summary.get.mockResolvedValue(baseSummary());
    API.summary.burnRate.mockResolvedValue(null);
    API.categories.list.mockResolvedValue([{ id: 'c1', nombre: 'Comida' }]);
    App.isDesktop.mockReturnValue(false);
  });

  test('savingKind classifies negative, positive and zero values', () => {
    expect(SummaryPage.savingKind(-5)).toBe('negative');
    expect(SummaryPage.savingKind(5)).toBe('saving');
    expect(SummaryPage.savingKind(0)).toBe('zero');
  });

  test('money delegates to HomePage.money', () => {
    expect(SummaryPage.money(10, 'EUR')).toBe(HomePage.money(10, 'EUR'));
  });

  test('render paints the result strip, breakdown and loads the calendar on mobile', async () => {
    API.transactions.list.mockResolvedValue([{ id: 't1', fecha: '2024-01-05' }]);
    await SummaryPage.render({ month: '2024-01' });
    expect(document.querySelector('.page-summary')).not.toBeNull();
    expect(document.querySelectorAll('.result-figure')).toHaveLength(3);
    expect(document.querySelector('.breakdown')).not.toBeNull();
    expect(HomePage.renderCalendar).toHaveBeenCalled();
  });

  test('render skips the calendar on desktop', async () => {
    App.isDesktop.mockReturnValue(true);
    await SummaryPage.render({ month: '2024-01' });
    expect(HomePage.renderCalendar).not.toHaveBeenCalled();
    expect(API.transactions.list).not.toHaveBeenCalled();
  });

  test('render shows the error state when the summary API fails', async () => {
    API.summary.get.mockRejectedValue(new Error('fail'));
    await SummaryPage.render({ month: '2024-01' });
    expect(document.querySelector('.error-state')).not.toBeNull();
  });

  test('render discards a stale response when the month changed meanwhile', async () => {
    let resolveFirst;
    API.summary.get.mockReturnValueOnce(new Promise(resolve => { resolveFirst = resolve; }));
    const first = SummaryPage.render({ month: '2024-01' });
    SummaryPage.currentMonth = '2024-02';
    resolveFirst(baseSummary());
    await first;
    expect(Motion.swap).not.toHaveBeenCalled();
  });

  test('renderBurnRate draws a chart with an indicator pill and today marker', async () => {
    const currentMonth = getCurrentMonth();
    API.summary.burnRate.mockResolvedValue({
      indicator: { text: 'Vas bien', direction: 'positive' },
      historical: [{ day: 1, cumulative: 10 }, { day: 2, cumulative: 20 }],
      currentMonth: [{ day: 1, cumulative: 15 }],
      currentDay: 1
    });
    await SummaryPage.render({ month: currentMonth });
    expect(document.querySelector('.pill-note')).not.toBeNull();
    expect(Viz.lineChart).toHaveBeenCalled();
  });

  test('renderIncomeSplit shows a note for normalized income and a split panel otherwise', async () => {
    API.summary.get.mockResolvedValueOnce(baseSummary({ normalizedIncome: true }));
    await SummaryPage.render({ month: '2024-01' });
    expect([...document.querySelectorAll('.panel-text')].some(el => el.textContent.includes('normalizaciones'))).toBe(true);
  });

  test('renderIncomeSplit returns a split panel with IVA footer when there is income', async () => {
    await SummaryPage.render({ month: '2024-01' });
    expect([...document.querySelectorAll('.panel-foot')].some(el => el.textContent.includes('IVA'))).toBe(true);
  });

  test('renderCurrencyTotals renders one row per currency', async () => {
    API.summary.get.mockResolvedValueOnce(baseSummary({ currencyTotals: [{ currency: 'USD', originalIncome: 10, normalizedIncome: 0, income: 10, expenses: 5, savings: 5 }] }));
    await SummaryPage.render({ month: '2024-01' });
    expect(document.querySelector('.currency-totals')).not.toBeNull();
    expect(document.querySelectorAll('.currency-row')).toHaveLength(1);
  });

  test('breakdown groups children under a details element when there is more than one', async () => {
    await SummaryPage.render({ month: '2024-01' });
    expect(document.querySelector('.bk-group')).not.toBeNull();
    expect(document.querySelectorAll('.bk-row.is-child')).toHaveLength(2);
  });

  test('breakdown renders a flat row when there are no real subcategories', async () => {
    API.summary.get.mockResolvedValueOnce(baseSummary({ porCategoria: [{ categoryId: 'c2', nombre: 'Otros', neto: 50, color: '#222', children: [] }] }));
    await SummaryPage.render({ month: '2024-01' });
    expect(document.querySelector('.bk-group')).toBeNull();
    expect(document.querySelector('.bk-row')).not.toBeNull();
  });

  test('result strip masks amounts when private', async () => {
    Viz.isPrivate.mockReturnValue(true);
    await SummaryPage.render({ month: '2024-01' });
    expect([...document.querySelectorAll('.result-value')].every(el => el.textContent === '••••••')).toBe(true);
  });

  test('renderResult shows a message when there is no income and when expenses exceed income', async () => {
    API.summary.get.mockResolvedValueOnce(baseSummary({ ingresos: 0, ahorro: 0, porCategoria: [] }));
    await SummaryPage.render({ month: '2024-01' });
    expect(document.querySelector('.result-caption').textContent).toContain('Sin ingresos');
    API.summary.get.mockResolvedValueOnce(baseSummary({ ingresos: 100, ahorro: -50, porCategoria: [] }));
    await SummaryPage.render({ month: '2024-02' });
    expect(document.querySelector('.result-caption').textContent).toContain('superaron');
  });
});
