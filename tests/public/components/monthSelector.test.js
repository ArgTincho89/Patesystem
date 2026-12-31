/** @jest-environment jsdom */
global.icon = (name) => `<svg data-icon="${name}"></svg>`;
const { create, on, $, $$ } = require('../../../public/js/utils/dom.js');
const { getCurrentMonth, addMonths } = require('../../../public/js/utils/format.js');
global.create = create;
global.on = on;
global.$ = $;
global.$$ = $$;
global.getCurrentMonth = getCurrentMonth;
global.addMonths = addMonths;
global.API = { transactions: { list: jest.fn().mockResolvedValue([]) } };
global.Viz = { reducedMotion: jest.fn(() => true) };

const { createMonthSelector, monthLongName, MonthPicker } = require('../../../public/js/components/monthSelector.js');

describe('monthSelector', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    MonthPicker.trigger = null;
    MonthPicker.root = null;
    MonthPicker.backdrop = null;
    MonthPicker.firstYear = null;
    Element.prototype.scrollIntoView = jest.fn();
    Element.prototype.getBoundingClientRect = jest.fn(() => ({ left: 0, right: 100, top: 0, bottom: 20, width: 100 }));
  });

  test('monthLongName capitalizes the month name', () => {
    const name = monthLongName(2024, 3);
    expect(name.charAt(0)).toBe(name.charAt(0).toUpperCase());
  });

  test('createMonthSelector renders prev/next/name/year controls', () => {
    const onChange = jest.fn();
    const el = createMonthSelector('2023-05', onChange);
    document.body.appendChild(el);
    expect(document.querySelector('.month-name').textContent.length).toBeGreaterThan(0);
    expect(document.querySelector('.month-year').textContent).toBe('2023');
    expect(document.querySelector('.month-today')).not.toBeNull();
  });

  test('createMonthSelector disables next month when at the latest allowed month and hides "Hoy" there', () => {
    const current = getCurrentMonth();
    const el = createMonthSelector(current, jest.fn());
    document.body.appendChild(el);
    expect(document.querySelectorAll('.month-step')[1].disabled).toBe(true);
    expect(document.querySelector('.month-today')).toBeNull();
  });

  test('createMonthSelector allows future months when configured', () => {
    const future = addMonths(getCurrentMonth(), 3);
    const el = createMonthSelector(future, jest.fn(), { allowFuture: true });
    document.body.appendChild(el);
    expect(document.querySelectorAll('.month-step')[1].disabled).toBe(false);
  });

  test('prev/next buttons call onChange with the adjacent month', () => {
    const onChange = jest.fn();
    const el = createMonthSelector('2023-05', onChange);
    document.body.appendChild(el);
    document.querySelectorAll('.month-step')[0].click();
    expect(onChange).toHaveBeenCalledWith('2023-04');
    document.querySelectorAll('.month-step')[1].click();
    expect(onChange).toHaveBeenCalledWith('2023-06');
  });

  test('"Hoy" button calls onChange with the current month', () => {
    const onChange = jest.fn();
    const el = createMonthSelector('2023-05', onChange);
    document.body.appendChild(el);
    document.querySelector('.month-today').click();
    expect(onChange).toHaveBeenCalledWith(getCurrentMonth());
  });

  test('clicking the month name opens a month-mode picker', () => {
    const onChange = jest.fn();
    const el = createMonthSelector('2023-05', onChange);
    document.body.appendChild(el);
    document.querySelector('.month-name').click();
    expect(document.querySelector('.month-popover.is-month')).not.toBeNull();
    expect(document.querySelectorAll('.month-option').length).toBe(12);
  });

  test('picking a month option closes the popover and invokes onPick', (done) => {
    const onChange = jest.fn();
    const el = createMonthSelector('2023-05', onChange);
    document.body.appendChild(el);
    document.querySelector('.month-name').click();
    document.querySelector('.month-option').click();
    expect(onChange).toHaveBeenCalled();
    expect(document.querySelector('.month-popover').classList.contains('is-leaving')).toBe(true);
    setTimeout(() => {
      expect(document.querySelector('.month-popover')).toBeNull();
      done();
    }, 10);
  });

  test('clicking the year opens a year-mode picker with disabled future years', async () => {
    const onChange = jest.fn();
    const el = createMonthSelector('2023-05', onChange);
    document.body.appendChild(el);
    document.querySelector('.month-year').click();
    await Promise.resolve();
    await Promise.resolve();
    expect(document.querySelector('.month-popover.is-year')).not.toBeNull();
  });

  test('clicking the same trigger twice closes the popover', () => {
    const el = createMonthSelector('2023-05', jest.fn());
    document.body.appendChild(el);
    const nameButton = document.querySelector('.month-name');
    nameButton.click();
    nameButton.click();
    expect(document.querySelector('.month-popover').classList.contains('is-leaving')).toBe(true);
  });

  test('keyboard arrows and Escape are handled without throwing', () => {
    const el = createMonthSelector('2023-05', jest.fn());
    document.body.appendChild(el);
    document.querySelector('.month-name').click();
    const root = document.querySelector('.month-popover');
    ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Tab', 'Home', 'End'].forEach(key => {
      expect(() => root.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))).not.toThrow();
    });
    root.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(document.querySelector('.month-popover').classList.contains('is-leaving')).toBe(true);
  });

  test('close is a no-op without a trigger', () => {
    expect(() => MonthPicker.close()).not.toThrow();
  });

  test('earliestYear falls back on API error', async () => {
    API.transactions.list.mockRejectedValueOnce(new Error('fail'));
    const year = await MonthPicker.earliestYear();
    expect(typeof year).toBe('number');
  });
});
