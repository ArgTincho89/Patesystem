/** @jest-environment jsdom */
const { FINANCE_QUOTES, pickFinanceQuote } = require('../../../public/js/utils/quotes.js');

describe('pickFinanceQuote', () => {
  beforeEach(() => localStorage.clear());

  test('returns a quote object with text and author', () => {
    const quote = pickFinanceQuote();
    expect(FINANCE_QUOTES).toContainEqual(quote);
    expect(typeof quote.text).toBe('string');
    expect(typeof quote.author).toBe('string');
  });

  test('stores the picked index in localStorage', () => {
    pickFinanceQuote();
    const stored = localStorage.getItem('pate_last_quote');
    expect(stored).not.toBeNull();
    expect(Number(stored)).toBeGreaterThanOrEqual(0);
  });

  test('avoids repeating the previously stored quote', () => {
    localStorage.setItem('pate_last_quote', '0');
    const original = Math.random;
    Math.random = () => 0;
    const quote = pickFinanceQuote();
    expect(quote).not.toBe(FINANCE_QUOTES[0]);
    Math.random = original;
  });

  test('works even if localStorage access throws', () => {
    const original = window.localStorage;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new Error('blocked'); }
    });
    expect(() => pickFinanceQuote()).not.toThrow();
    Object.defineProperty(window, 'localStorage', { configurable: true, value: original });
  });
});
