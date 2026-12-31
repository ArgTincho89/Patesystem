/** @jest-environment jsdom */
const {
  formatearEuro, formatearMoneda, formatearMonedaConCodigo, parseFecha,
  formatFechaLarga, formatFechaCorta, formatMonth, formatMonthLabel,
  getCurrentMonth, getToday, addMonths, groupTransactionsByDate
} = require('../../../public/js/utils/format.js');

describe('format utilities', () => {
  beforeEach(() => localStorage.clear());

  test('formatearEuro uses the stored currency or defaults to EUR', () => {
    expect(formatearEuro(10)).toContain('10');
    localStorage.setItem('pate_app_currency', 'USD');
    expect(formatearEuro(10)).toMatch(/US\$|USD/);
  });

  test('formatearMoneda falls back gracefully for an invalid currency', () => {
    expect(formatearMoneda(10, 'NOTACODE')).toContain('NOTACODE');
  });

  test('formatearMoneda formats a zero-decimal currency amount', () => {
    const result = formatearMoneda(1000, 'JPY');
    expect(result).toContain('JPY');
    expect(result).toContain('1.000');
  });

  test('formatearMonedaConCodigo formats amount with currency code prefix', () => {
    expect(formatearMonedaConCodigo(2500, 'EUR')).toContain('EUR');
    expect(formatearMonedaConCodigo(2500, 'JPY')).toContain('JPY');
  });

  test('formatearMonedaConCodigo falls back on invalid currency', () => {
    expect(formatearMonedaConCodigo(10, 'NOTACODE')).toBe('NOTACODE 10,00');
  });

  test('parseFecha builds a local date from an ISO string', () => {
    const date = parseFecha('2024-03-15');
    expect(date.getFullYear()).toBe(2024);
    expect(date.getMonth()).toBe(2);
    expect(date.getDate()).toBe(15);
  });

  test('formatFechaLarga and formatFechaCorta produce non-empty strings', () => {
    expect(formatFechaLarga('2024-03-15').length).toBeGreaterThan(0);
    expect(formatFechaCorta('2024-03-15').length).toBeGreaterThan(0);
  });

  test('formatMonth capitalizes the month name with year', () => {
    const label = formatMonth('2024-03');
    expect(label.charAt(0)).toBe(label.charAt(0).toUpperCase());
    expect(label).toContain('2024');
  });

  test('formatMonthLabel includes month and year', () => {
    const label = formatMonthLabel('2024-01');
    expect(label).toContain('2024');
  });

  test('getCurrentMonth returns a YYYY-MM slice of getToday', () => {
    expect(getCurrentMonth()).toMatch(/^\d{4}-\d{2}$/);
  });

  test('getToday returns a YYYY-MM-DD string', () => {
    expect(getToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('addMonths advances and wraps the year', () => {
    expect(addMonths('2024-11', 2)).toBe('2025-01');
    expect(addMonths('2024-03', -1)).toBe('2024-02');
  });

  test('groupTransactionsByDate groups and sorts descending by date', () => {
    const groups = groupTransactionsByDate([
      { fecha: '2024-01-01', id: 1 },
      { fecha: '2024-01-02', id: 2 },
      { fecha: '2024-01-01', id: 3 }
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0].fecha).toBe('2024-01-02');
    expect(groups[1].items).toHaveLength(2);
  });

  test('groupTransactionsByDate handles an empty list', () => {
    expect(groupTransactionsByDate([])).toEqual([]);
  });
});
