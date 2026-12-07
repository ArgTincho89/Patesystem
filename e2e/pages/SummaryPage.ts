import { Page, expect, Locator } from '@playwright/test';
import { BasePage } from './BasePage';
import { expectAmount, splitLabelAmount } from './amount';

/** Resumen (mobile experience page; in Escritorio the same content lives in Inicio > Analítica). */
export class SummaryPage extends BasePage {
  readonly selectors = {
    navbar: 'body.is-signed-in #navbar',
    page: '.page-summary:not(.is-loading)',
    resultStrip: '.page-summary .result-strip',
    panelTitle: '.section-title',
  };

  constructor(page: Page) {
    super(page);
  }

  async navigate(): Promise<void> {
    await this.goto('/summary');
    await this.page.waitForSelector(this.selectors.navbar, { state: 'attached' });
    await this.page.waitForSelector(this.selectors.page, { state: 'visible' });
    await this.page.waitForLoadState('networkidle');
  }

  private figure(label: string): Locator {
    return this.page.locator('.page-summary .result-figure').filter({ has: this.page.locator('.result-label', { hasText: label }) });
  }

  async expectSummaryLoaded(): Promise<void> {
    await expect(this.figure('Ingresos')).toBeVisible();
    await expect(this.figure('Gastos netos')).toBeVisible();
    await expect(this.figure('Ahorro')).toBeVisible();
  }

  async expectIvaBadge(amountText: string): Promise<void> {
    const note = this.page.locator('.page-summary .panel-foot').filter({ hasText: 'IVA acumulado' });
    await expect(note).toBeVisible();
    await expectAmount(note, amountText);
  }

  private panel(title: string): Locator {
    return this.page.locator('.page-summary .panel').filter({ has: this.page.locator(this.selectors.panelTitle, { hasText: title }) });
  }

  async expectChartTitle(title: string): Promise<void> {
    await expect(this.panel(title).first()).toBeVisible();
  }

  private async expectSplitLegend(title: string, text: string): Promise<void> {
    const { label, amount } = splitLabelAmount(text);
    const row = this.panel(title).locator('.split-legend > div').filter({ has: this.page.locator('dt', { hasText: new RegExp(`^\\s*${label}\\s*$`) }) });
    await expect(row).toHaveCount(1);
    await expectAmount(row.locator('.split-amount'), amount);
  }

  async expectFvLegendContains(text: string): Promise<void> {
    await this.expectSplitLegend('Fijo vs Variable', text);
  }

  async expectIncomeABLegendContains(text: string): Promise<void> {
    await this.expectSplitLegend('Ingresos A vs B', text);
  }

  async expectCategoryBar(categoryName: string, amountText: string): Promise<void> {
    const row = this.page.locator('.page-summary .bk-row').filter({ has: this.page.locator('.bk-name', { hasText: categoryName }) }).first();
    await expect(row).toBeVisible();
    await expectAmount(row.locator('.bk-amount'), amountText);
    await expect(row.locator('.bk-bar > i')).toBeVisible();
  }

  async expectGoalProgressLabel(label: string): Promise<void> {
    await expect(this.page.locator('.page-summary .glance-item').filter({ hasText: label })).toBeVisible();
  }

  async expectGoalProgressPercentage(label: string, percentage: string): Promise<void> {
    const item = this.page.locator('.page-summary .glance-item').filter({ hasText: label });
    await expect(item.locator('.glance-pct')).toContainText(percentage);
  }
}
