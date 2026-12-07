import { Page, expect, Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** Análisis (route /estadisticas): period selector, category chips and SVG charts. */
export class StatisticsPage extends BasePage {
  readonly selectors = {
    navbar: 'body.is-signed-in #navbar',
    page: '.page-trends:not(.is-loading)',
    periodSelector: '.page-trends .page-head .segmented',
    periodButton: '.page-trends .page-head .segmented-option',
    categoryChip: '.page-trends .filter-chip',
    chart: 'svg.viz-svg',
  };

  constructor(page: Page) {
    super(page);
  }

  async navigate(): Promise<void> {
    await this.goto('/estadisticas');
    await this.page.waitForSelector(this.selectors.navbar, { state: 'attached' });
    await this.page.waitForSelector(this.selectors.page, { state: 'visible' });
    await this.page.waitForLoadState('networkidle');
  }

  periodButton(label: string): Locator {
    return this.page.locator(this.selectors.periodButton).filter({ hasText: label });
  }

  async expectPeriodSelector(): Promise<void> {
    await expect(this.page.locator(this.selectors.periodSelector)).toBeVisible();
    await expect(this.page.locator(this.selectors.periodButton)).toHaveCount(3);
  }

  async selectPeriod(period: '3m' | '6m' | '12m'): Promise<void> {
    const labelMap = { '3m': '3 meses', '6m': '6 meses', '12m': '12 meses' };
    const button = this.periodButton(labelMap[period]);
    await button.click();
    await this.page.waitForLoadState('networkidle');
    await this.expectPeriodActive(labelMap[period]);
  }

  async expectPeriodActive(label: string): Promise<void> {
    await expect(this.page.locator(this.selectors.periodButton).filter({ hasText: label })).toHaveAttribute('aria-pressed', 'true');
  }

  async selectCategoryFilter(categoryName: string): Promise<void> {
    await this.page.locator(this.selectors.categoryChip).filter({ hasText: categoryName }).click();
    await this.page.waitForLoadState('networkidle');
    await this.expectCategoryActive(categoryName);
  }

  async expectCategoryActive(categoryName: string): Promise<void> {
    await expect(this.page.locator(this.selectors.categoryChip).filter({ hasText: categoryName })).toHaveAttribute('aria-pressed', 'true');
  }

  /** A chart panel is present when its title is shown and it holds a drawn SVG chart. */
  async expectChartTitle(title: string): Promise<void> {
    const panel = this.page.locator('.page-trends .panel').filter({ has: this.page.locator('.section-title', { hasText: title }) }).first();
    await expect(panel).toBeVisible();
    await expect(panel.locator(this.selectors.chart).first()).toBeVisible();
  }

  async expectChartRendered(): Promise<void> {
    await expect(this.page.locator(`.page-trends ${this.selectors.chart}`).first()).toBeVisible();
  }
}
