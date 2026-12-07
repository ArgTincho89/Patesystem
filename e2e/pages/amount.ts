import { Locator, expect } from '@playwright/test';

/**
 * The UI formats money for people ("€ 2.000", "−€ 150,50", "EUR 2.000,00") and
 * animates figures while they count up. Scenarios keep writing amounts as
 * "EUR 2.000,00"; these helpers compare the numeric value instead of the
 * exact formatting, and retry until any count-up animation has settled.
 */
export function parseAmount(text: string): number {
  const negative = /[−-]/.test(text);
  const cleaned = text.replace(/[^\d,.]/g, '');
  if (!cleaned) return NaN;
  // es-AR / es-ES: "." groups thousands and "," marks decimals.
  const normalized = cleaned.replace(/\./g, '').replace(',', '.');
  const value = parseFloat(normalized);
  return negative ? -value : value;
}

export async function expectAmount(locator: Locator, expectedText: string, options: { attribute?: string } = {}): Promise<void> {
  const expected = parseAmount(expectedText);
  await expect
    .poll(async () => {
      const text = options.attribute ? (await locator.getAttribute(options.attribute)) ?? '' : await locator.innerText();
      return parseAmount(text);
    }, { timeout: 8000 })
    .toBeCloseTo(expected, 2);
}

/** "Fijo: EUR 600,00" -> { label: "Fijo", amount: "EUR 600,00" } */
export function splitLabelAmount(text: string): { label: string; amount: string } {
  const index = text.indexOf(':');
  return { label: text.slice(0, index).trim(), amount: text.slice(index + 1).trim() };
}
