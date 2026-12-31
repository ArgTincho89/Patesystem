/** @jest-environment jsdom */
global.icon = (name) => `<svg data-icon="${name}"></svg>`;
const { $, $$, create, on } = require('../../../public/js/utils/dom.js');
const { getCurrentMonth, addMonths } = require('../../../public/js/utils/format.js');
global.$ = $;
global.$$ = $$;
global.create = create;
global.on = on;
global.getCurrentMonth = getCurrentMonth;
global.addMonths = addMonths;

global.API = {
  trends: { get: jest.fn() },
  categories: { list: jest.fn() },
  accounts: { settings: jest.fn() }
};
global.Motion = { swap: jest.fn((content, page) => content.replaceChildren(page)) };
global.Viz = {
  moneyCompact: jest.fn(value => `$${value}`),
  legend: jest.fn(() => document.createElement('ul')),
  barChart: jest.fn(),
  lineChart: jest.fn(),
  formatPercent: jest.fn(value => `${value}%`)
};
global.HomePage = { errorState: jest.fn(message => create('div', { className: 'error-state', textContent: message })), money: jest.fn(value => `$${value}`) };
global.SummaryPage = { savingKind: jest.fn(() => 'positive') };

const EstadisticasPage = require('../../../public/js/pages/trends.js');

function sampleTrends(overrides = {}) {
  return {
    monthlyData: [
      { month: '2024-01', ingresos: 1000, gastosNetos: 600, ahorro: 400, porcentajeA: 60, porcentajeB: 40, ivaAcumulado: 50, porCategoria: [{ categoryId: 'c1', neto: 100 }] },
      { month: '2024-02', ingresos: 1100, gastosNetos: 700, ahorro: 400, porcentajeA: 55, porcentajeB: 45, ivaAcumulado: 0, porCategoria: [{ categoryId: 'c1', neto: 150 }] }
    ],
    categoryTrends: { c1: { months: [{ neto: 100 }, { neto: 150 }] } },
    ...overrides
  };
}

function sampleCategories() {
  return [{ id: 'c1', nombre: 'Comida', color: '#111', parentId: null }];
}

describe('EstadisticasPage', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="page-content"></div>';
    jest.clearAllMocks();
    EstadisticasPage.selectedCategory = null;
    EstadisticasPage.period = '6m';
    localStorage.clear();
    API.trends.get.mockResolvedValue(sampleTrends());
    API.categories.list.mockResolvedValue(sampleCategories());
    API.accounts.settings.mockResolvedValue({ appCurrency: 'EUR' });
  });

  test('months maps the period key to a month count', () => {
    EstadisticasPage.period = '3m';
    expect(EstadisticasPage.months()).toBe(3);
    EstadisticasPage.period = '12m';
    expect(EstadisticasPage.months()).toBe(12);
    EstadisticasPage.period = '6m';
    expect(EstadisticasPage.months()).toBe(6);
  });

  test('render fetches data and paints the page with results strip and charts', async () => {
    await EstadisticasPage.render({});
    expect(API.trends.get).toHaveBeenCalled();
    expect(document.querySelector('.page-trends')).not.toBeNull();
    expect(document.querySelectorAll('.result-figure')).toHaveLength(3);
    expect(Viz.barChart).toHaveBeenCalled();
    expect(Viz.lineChart).toHaveBeenCalled();
  });

  test('render honors params for category and period', async () => {
    await EstadisticasPage.render({ category: 'c1', period: '12m' });
    expect(EstadisticasPage.selectedCategory).toBe('c1');
    expect(EstadisticasPage.period).toBe('12m');
  });

  test('render shows an empty state when there is no monthly data', async () => {
    API.trends.get.mockResolvedValue(sampleTrends({ monthlyData: [] }));
    await EstadisticasPage.render({});
    expect(document.querySelector('.empty-state')).not.toBeNull();
    expect(Viz.barChart).not.toHaveBeenCalled();
  });

  test('render shows the HomePage error state when the API fails', async () => {
    API.trends.get.mockRejectedValue(new Error('boom'));
    await EstadisticasPage.render({});
    expect(HomePage.errorState).toHaveBeenCalledWith('boom');
    expect(document.querySelector('.error-state')).not.toBeNull();
  });

  test('clicking a period button refreshes with the new period', async () => {
    await EstadisticasPage.render({});
    API.trends.get.mockClear();
    document.querySelectorAll('.segmented-option')[0].click();
    expect(EstadisticasPage.period).toBe('3m');
    await Promise.resolve();
    await Promise.resolve();
    expect(API.trends.get).toHaveBeenCalled();
  });

  test('clicking the same period button again is a no-op', async () => {
    await EstadisticasPage.render({});
    API.trends.get.mockClear();
    const current = document.querySelector('.segmented-option[aria-pressed="true"]');
    current.click();
    expect(API.trends.get).not.toHaveBeenCalled();
  });

  test('clicking a category chip filters by that category', async () => {
    await EstadisticasPage.render({});
    API.trends.get.mockClear();
    const chip = [...document.querySelectorAll('.filter-chip')].find(el => el.textContent.includes('Comida'));
    chip.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(EstadisticasPage.selectedCategory).toBe('c1');
  });

  test('render draws a category evolution panel when a category is selected and has data', async () => {
    await EstadisticasPage.render({ category: 'c1' });
    expect(document.querySelector('.page-trends')).not.toBeNull();
    expect(Viz.lineChart).toHaveBeenCalled();
  });

  test('render skips the IVA panel note branch when iva is present and shows it when absent', async () => {
    await EstadisticasPage.render({});
    expect(document.querySelector('.calm-note')).toBeNull();
    API.trends.get.mockResolvedValue(sampleTrends({ monthlyData: [
      { month: '2024-01', ingresos: 100, gastosNetos: 50, ahorro: 50, porcentajeA: 0, porcentajeB: 0, ivaAcumulado: 0, porCategoria: [] }
    ] }));
    await EstadisticasPage.render({});
    expect(document.querySelector('.calm-note')).not.toBeNull();
  });

  test('a stale request is discarded when the period changes before it resolves', async () => {
    let resolveFirst;
    API.trends.get.mockReturnValueOnce(new Promise(resolve => { resolveFirst = resolve; }));
    const content = document.getElementById('page-content');
    const firstRender = EstadisticasPage.render({});
    EstadisticasPage.period = '12m';
    const secondRefresh = EstadisticasPage.refresh(content);
    resolveFirst(sampleTrends());
    await firstRender;
    await secondRefresh;
    expect(Motion.swap).toHaveBeenCalledTimes(1);
  });
});
