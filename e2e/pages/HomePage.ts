import { Page, expect, Locator } from '@playwright/test';
import { BasePage } from './BasePage';
import { TransactionForm, TransactionFormData } from './TransactionForm';
import { expectAmount, parseAmount, splitLabelAmount } from './amount';

/**
 * Inicio ("Flujo" design).
 * - Both experiences: month title with arrows and pickers, the flow hero (net
 *   savings, Ingresos/Gastos/Reintegros and a Sankey), wallet cards and the ledger.
 * - Escritorio: a sticky "Analítica" column with Resumen/Categorías/Evolución/Metas tabs.
 * - Móvil: the ledger only; daily spend and goals live in Resumen.
 */
export class HomePage extends BasePage {
  readonly selectors = {
    navbar: 'body.is-signed-in #navbar',
    page: '.page-home:not(.is-loading)',
    hero: '.page-home .flow-hero',
    newTransaction: '.side-new:visible, .dock-add:visible',
    modalTitle: '.modal-overlay #modal-title',
    transactionItem: '.page-home .tx',
    transactionTitle: '.page-home .tx-title',
    eyeToggle: '.page-home .page-actions button[aria-pressed]',
    pageHead: '.page-home .page-head',
    monthNav: '.page-home .month-nav',
    monthLabel: '.page-home .month-label',
    analytics: '.home-analytics',
    tooltip: '.viz-tip',
  };

  constructor(page: Page) {
    super(page);
  }

  async navigate(): Promise<void> {
    await this.goto('/home');
    await this.waitForHome();
  }

  async waitForHome(): Promise<void> {
    await this.page.waitForSelector(this.selectors.navbar, { state: 'attached' });
    await this.page.waitForSelector(this.selectors.page, { state: 'visible' });
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.locator(this.selectors.hero)).toBeVisible();
  }

  async openNewTransaction(): Promise<TransactionForm> {
    const trigger = this.page.locator(this.selectors.newTransaction).first();
    await trigger.waitFor({ state: 'visible' });
    for (let attempt = 0; attempt < 3; attempt++) {
      await trigger.click();
      try {
        await expect(this.page.locator(this.selectors.modalTitle)).toContainText('Nueva transacción', { timeout: 2000 });
        return new TransactionForm(this.page);
      } catch {
        if (attempt === 2) throw new Error('El modal de nueva transacción no se abrió');
        await this.page.waitForTimeout(300);
      }
    }
    throw new Error('El modal de nueva transacción no se abrió');
  }

  async submitTransaction(data: TransactionFormData): Promise<void> {
    const form = await this.openNewTransaction();
    await form.submit(data);
    await this.waitForHome();
  }

  async createExpense(categoryName: string, titulo: string, monto: number, fecha?: string, clasificacion: 'fijo' | 'variable' = 'variable', comments?: string, accountName?: string): Promise<void> {
    await this.submitTransaction({ tipo: 'expense', categoryName, titulo, monto, fecha, clasificacion, comments, accountName });
  }

  async expectTransactionVisible(titulo: string): Promise<void> {
    await expect(this.page.locator(this.selectors.transactionTitle).filter({ hasText: titulo }).first()).toBeVisible();
  }

  async expectTransactionNotVisible(titulo: string): Promise<void> {
    await expect(this.page.locator(this.selectors.transactionTitle).filter({ hasText: titulo })).toHaveCount(0);
  }

  // ---------------------------------------------------------------------------
  // Month figures shown in the hero.
  private metric(label: string): Locator {
    return this.page.locator('.page-home .flow-metric').filter({ has: this.page.locator('dt', { hasText: new RegExp(`^${label}$`) }) }).locator('dd');
  }

  /**
   * "Ingresos" and "Reintegros" come from the hero metrics, "Ahorro" from the
   * hero's net figure, and "Gastos" is the net spending of the month (what the
   * hero sentence says left: expenses minus refunds).
   */
  async expectStatContains(label: string, text: string): Promise<void> {
    if (label === 'Ahorro') {
      await expectAmount(this.page.locator('.page-home .flow-amount'), text, { attribute: 'data-public-value' });
      return;
    }
    if (label === 'Gastos' || label === 'Gastos netos') {
      const sentence = this.page.locator('.page-home .flow-sentence');
      await expect(sentence).toBeVisible();
      await expect.poll(async () => {
        const match = (await sentence.innerText()).match(/salieron (.+?)\.(?:\s|$)/);
        return match ? parseAmount(match[1]) : NaN;
      }, { timeout: 8000 }).toBeCloseTo(parseAmount(text), 2);
      return;
    }
    await expectAmount(this.metric(label), text);
  }

  async getStatValue(label: string): Promise<string> {
    return this.metric(label).innerText();
  }

  // ---------------------------------------------------------------------------
  // Privacy.
  async toggleEye(): Promise<void> {
    const btn = this.page.locator(this.selectors.eyeToggle);
    await btn.waitFor({ state: 'visible' });
    const pressed = await btn.getAttribute('aria-pressed');
    await btn.click();
    await expect(this.page.locator(this.selectors.eyeToggle)).not.toHaveAttribute('aria-pressed', pressed ?? '');
    await this.waitForHome();
  }

  async expectValuesBlurred(): Promise<void> {
    await expect(this.metric('Ingresos')).toHaveText('••••••');
    await expect(this.page.locator('.page-home .flow-amount')).toHaveAttribute('aria-label', 'Importe oculto');
  }

  async expectValuesNotBlurred(): Promise<void> {
    await expect(this.metric('Ingresos')).not.toHaveText('••••••');
    await expect(this.page.locator('.page-home .flow-amount')).not.toHaveAttribute('aria-label', 'Importe oculto');
  }

  async expectPrivacyState(hidden: boolean): Promise<void> {
    const eye = this.page.locator(this.selectors.eyeToggle);
    await expect(eye).toHaveAttribute('aria-pressed', String(hidden));
    await expect(eye).toHaveAttribute('aria-label', hidden ? 'Mostrar importes' : 'Ocultar importes');
    const amounts = this.page.locator('.page-home .tx-amount');
    if (await amounts.count()) {
      if (hidden) await expect(amounts.first()).toHaveText('••••••');
      else await expect(amounts.first()).not.toHaveText('••••••');
    }
  }

  // ---------------------------------------------------------------------------
  // Month selector.
  async navigateMonth(direction: 'prev' | 'next'): Promise<void> {
    const nav = this.page.locator(this.selectors.monthNav);
    await nav.waitFor({ state: 'visible' });
    const previousMonth = await this.getMonthLabel();
    await nav.locator('.month-step').nth(direction === 'prev' ? 0 : 1).click();
    await expect.poll(() => this.getMonthLabel()).not.toBe(previousMonth);
    await this.waitForHome();
  }

  async getMonthLabel(): Promise<string> {
    const label = this.page.locator(this.selectors.monthLabel);
    const name = (await label.locator('.month-name').innerText()).trim();
    const year = (await label.locator('.month-year').innerText()).trim();
    return `${name} ${year}`;
  }

  async expectMonthLabelHasFullMonthAndYear(): Promise<void> {
    const label = await this.getMonthLabel();
    expect(label).toMatch(/^(Enero|Febrero|Marzo|Abril|Mayo|Junio|Julio|Agosto|Septiembre|Octubre|Noviembre|Diciembre) \d{4}$/);
    expect(label).not.toContain(' de ');
  }

  async expectDesktopMonthCenteredAndLarger(): Promise<void> {
    const layout = await this.page.locator(this.selectors.pageHead).evaluate(head => {
      const headBounds = head.getBoundingClientRect();
      const month = head.querySelector('.month-nav')!.getBoundingClientRect();
      const label = head.querySelector('.month-label')!;
      const actions = head.querySelector('.page-actions')!.getBoundingClientRect();
      return {
        centered: Math.abs((month.left + month.right) / 2 - (headBounds.left + headBounds.right) / 2) < 2,
        larger: parseFloat(getComputedStyle(label).fontSize) > parseFloat(getComputedStyle(document.body).fontSize),
        separated: month.right <= actions.left || month.left >= actions.right,
      };
    });
    expect(layout.centered).toBe(true);
    expect(layout.larger).toBe(true);
    expect(layout.separated).toBe(true);
  }

  async expectDesktopMonthArrowsVisibleAndSeparated(): Promise<void> {
    const layout = await this.page.locator(this.selectors.monthNav).evaluate(nav => {
      const buttons = Array.from(nav.querySelectorAll('.month-step'));
      const label = nav.querySelector('.month-label')!.getBoundingClientRect();
      const previous = buttons[0].getBoundingClientRect();
      const next = buttons[1].getBoundingClientRect();
      const pointHits = (button: Element, rect: DOMRect) => {
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return hit === button || button.contains(hit);
      };
      return {
        buttonsPresent: buttons.length === 2,
        buttonsVisible: buttons.every(button => {
          const bounds = button.getBoundingClientRect();
          return getComputedStyle(button).visibility === 'visible' && bounds.width >= 28 && bounds.height >= 28
            && bounds.left >= 0 && bounds.right <= window.innerWidth;
        }),
        columnsSeparated: previous.right <= label.left && label.right <= next.left,
        buttonsClickable: pointHits(buttons[0], previous) && pointHits(buttons[1], next),
      };
    });
    expect(layout.buttonsPresent).toBe(true);
    expect(layout.buttonsVisible).toBe(true);
    expect(layout.columnsSeparated).toBe(true);
    expect(layout.buttonsClickable).toBe(true);
  }

  async openMonthPicker(kind: 'month' | 'year'): Promise<void> {
    await this.page.locator(`${this.selectors.monthLabel} .month-${kind === 'month' ? 'name' : 'year'}`).click();
    await expect(this.page.locator('.month-popover:not(.is-leaving)')).toBeVisible();
  }

  async pickOption(text: string): Promise<void> {
    await this.page.locator('.month-popover:not(.is-leaving) .month-option').filter({ hasText: new RegExp(`^${text}$`, 'i') }).click();
    await expect(this.page.locator('.month-popover:not(.is-leaving)')).toHaveCount(0);
    await this.waitForHome();
  }

  // ---------------------------------------------------------------------------
  // Navigation per experience.
  async expectDesktopSummaryNavigationHidden(): Promise<void> {
    await expect(this.page.locator('.side [data-route="/summary"]')).toHaveCount(0);
    await expect(this.page.getByRole('tab', { name: 'Resumen', exact: true })).toBeVisible();
  }

  async expectMobileSummaryNavigationAvailable(): Promise<void> {
    await expect(this.page.locator('.dock [data-route="/summary"]')).toBeVisible();
  }

  async openSummaryFromMobileNavigation(): Promise<void> {
    await this.page.locator('.dock [data-route="/summary"]').click();
  }

  async expectSummaryRouteAvailable(): Promise<void> {
    await expect(this.page).toHaveURL(/#\/summary(?:\?|$)/);
    await expect(this.page.locator('.page-summary .result-strip')).toBeVisible();
    // In the mobile experience Resumen also holds the daily spend heatmap.
    await expect(this.page.locator('.page-summary .heat')).toBeVisible();
  }

  async expectMobileHomeStructure(): Promise<void> {
    await expect(this.page.locator('body.mobile-mode')).toHaveCount(1);
    await expect(this.page.locator(this.selectors.hero)).toBeVisible();
    await expect(this.page.locator('.page-home .ledger')).toBeVisible();
    await expect(this.page.locator(this.selectors.analytics)).toHaveCount(0);
    await expect(this.page.locator('.page-home .heat')).toHaveCount(0);
    await expect(this.page.locator('.dock-add')).toBeVisible();
  }

  // ---------------------------------------------------------------------------
  // Escritorio: Analítica column.
  async expectAnalyticsPanel(): Promise<void> {
    const panel = this.page.locator(this.selectors.analytics);
    await expect(panel).toBeVisible();
    await expect(panel.getByRole('heading', { name: 'Analítica' })).toBeVisible();
    await expect(panel.getByRole('tab')).toHaveText(['Resumen', 'Categorías', 'Evolución', 'Metas']);
  }

  async openAnalyticsTab(label: string): Promise<void> {
    const tab = this.page.getByRole('tab', { name: label, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
  }

  private analyticsPanel(title: string): Locator {
    return this.page.locator(`${this.selectors.analytics} .panel`).filter({ has: this.page.locator('.section-title', { hasText: title }) }).first();
  }

  async expectAnalyticsResult(label: string, text: string): Promise<void> {
    const figure = this.page.locator(`${this.selectors.analytics} .result-figure`).filter({ has: this.page.locator('.result-label', { hasText: new RegExp(`^${label}$`) }) });
    await expectAmount(figure.locator('.result-value'), text);
  }

  async expectAnalyticsCategory(categoryName: string, text: string): Promise<void> {
    const row = this.page.locator(`${this.selectors.analytics} .bk-row`).filter({ has: this.page.locator('.bk-name', { hasText: categoryName }) }).first();
    await expect(row).toBeVisible();
    await expectAmount(row.locator('.bk-amount'), text);
  }

  async expectAnalyticsLegend(title: string, text: string): Promise<void> {
    const { label, amount } = splitLabelAmount(text);
    const row = this.analyticsPanel(title).locator('.split-legend > div').filter({ has: this.page.locator('dt', { hasText: new RegExp(`^\\s*${label}\\s*$`) }) });
    await expectAmount(row.locator('.split-amount'), amount);
  }

  /** Hovers the chart inside the panel titled `title` and returns the tooltip text. */
  async hoverChartPoint(title: string): Promise<string> {
    const panel = this.analyticsPanel(title);
    const hit = panel.locator('.viz-hit').first();
    await expect(hit).toBeVisible();
    await hit.scrollIntoViewIfNeeded();
    const box = (await hit.boundingBox())!;
    await this.page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2);
    await this.page.mouse.move(box.x + box.width * 0.92, box.y + box.height / 2);
    const tooltip = this.page.locator(this.selectors.tooltip);
    await expect(tooltip).toBeVisible();
    return tooltip.innerText();
  }

  async expectDonutKeyboardAccessible(): Promise<void> {
    const arc = this.page.locator(`${this.selectors.analytics} .viz-donut-arc[tabindex="0"]`).first();
    await expect(arc).toHaveAttribute('aria-label', /\d+\s?%/);
    await arc.focus();
    await expect(arc).toBeFocused();
  }

  async expectNoHorizontalPageOverflow(): Promise<void> {
    const overflow = await this.page.evaluate(() => ({
      document: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      body: document.body.scrollWidth > document.body.clientWidth,
    }));
    expect(overflow.document).toBe(false);
    expect(overflow.body).toBe(false);
  }

  async expectDesktopLayoutWithinViewport(): Promise<void> {
    const layout = await this.page.locator('#page-content').evaluate(element => {
      const bounds = element.getBoundingClientRect();
      const head = element.querySelector('.page-home .page-head')!.getBoundingClientRect();
      const month = element.querySelector('.page-home .month-nav')!.getBoundingClientRect();
      const actions = element.querySelector('.page-home .page-actions')!.getBoundingClientRect();
      const blocks = Array.from(element.querySelectorAll('.flow-hero, .wallet, .ledger, .home-analytics'), node => node.getBoundingClientRect());
      const overlap = month.left < actions.right && month.right > actions.left && month.top < actions.bottom && month.bottom > actions.top;
      return {
        inside: bounds.right <= window.innerWidth + 1 && blocks.every(block => block.width > 0 && block.right <= window.innerWidth + 1),
        overlap,
        centered: Math.abs((month.left + month.right) / 2 - (head.left + head.right) / 2) < 2,
      };
    });
    expect(layout.inside).toBe(true);
    expect(layout.overlap).toBe(false);
    expect(layout.centered).toBe(true);
  }

  // ---------------------------------------------------------------------------
  // Transactions.
  async createIncome(titulo: string, monto: number, clasificacion: 'A' | 'B' | 'Mixto', options: { fecha?: string; montoA?: number; montoB?: number; ivaPorcentaje?: number; accountName?: string } = {}): Promise<void> {
    await this.submitTransaction({
      tipo: 'income', titulo, monto, fecha: options.fecha, clasificacion,
      montoA: options.montoA, montoB: options.montoB, ivaPorcentaje: options.ivaPorcentaje, accountName: options.accountName,
    });
  }

  async createRefund(categoryName: string, titulo: string, monto: number, fecha?: string, accountName?: string): Promise<void> {
    await this.submitTransaction({ tipo: 'refund', categoryName, titulo, monto, fecha, accountName });
  }

  async createRecurringExpense(categoryName: string, titulo: string, monto: number, fecha?: string, clasificacion: 'fijo' | 'variable' = 'fijo', accountName?: string): Promise<void> {
    await this.submitTransaction({
      tipo: 'expense', categoryName, titulo, monto, fecha, clasificacion,
      recurrent: true, frecuencia: 'monthly', indeterminado: true, accountName,
    });
  }

  private async openTransactionOptions(titulo: string): Promise<void> {
    const item = this.page.locator(this.selectors.transactionItem).filter({ has: this.page.locator('.tx-title', { hasText: titulo }) }).first();
    await item.waitFor({ state: 'visible' });
    await item.click();
    await expect(this.page.locator(this.selectors.modalTitle)).toContainText('Detalle del movimiento', { timeout: 5000 });
  }

  async editTransaction(titulo: string, nuevoTitulo: string, nuevoMonto?: number): Promise<void> {
    await this.openTransactionOptions(titulo);
    await this.page.locator('.modal-overlay button:has-text("Editar")').click();
    const form = new TransactionForm(this.page);
    await form.waitForOpen();
    if (nuevoTitulo) await form.fillTitle(nuevoTitulo);
    if (nuevoMonto !== undefined) await form.fillAmount(nuevoMonto);
    await form.save();
    await this.waitForHome();
  }

  async editTransactionComments(titulo: string, comments: string): Promise<void> {
    await this.openTransactionOptions(titulo);
    await this.page.locator('.modal-overlay button:has-text("Editar")').click();
    const form = new TransactionForm(this.page);
    await form.waitForOpen();
    await form.fillComments(comments);
    await form.save();
    await this.waitForHome();
  }

  async expectTransactionCommentsInDetailAndEdit(titulo: string, comments: string): Promise<void> {
    await this.openTransactionOptions(titulo);
    const row = this.page.locator('.modal-overlay .detail-list > div').filter({ has: this.page.locator('dt', { hasText: 'Comentarios' }) });
    await expect(row).toBeVisible();
    await expect(row.locator('dd')).toHaveText(comments);
    await expect(this.page.locator('.modal-overlay img')).toHaveCount(0);
    await this.page.locator('.modal-overlay button:has-text("Editar")').click();
    await expect(this.page.locator('#transaction-comments')).toHaveValue(comments);
    await this.page.locator('.modal-overlay button:has-text("Cancelar")').click();
    await this.page.waitForSelector('.modal-overlay', { state: 'detached', timeout: 10000 });
  }

  async expectDesktopTransactionCommentTooltip(titulo: string, comments: string): Promise<void> {
    const item = this.page.locator(this.selectors.transactionItem).filter({ has: this.page.locator('.tx-title', { hasText: titulo }) }).first();
    await expect(item).toHaveAttribute('title', `Comentarios: ${comments}`);
    await expect(item).not.toContainText(comments);
    await item.hover();
  }

  async deleteTransaction(titulo: string): Promise<void> {
    await this.openTransactionOptions(titulo);
    await this.page.locator('.modal-overlay button:has-text("Eliminar")').click();
    await this.expectTransactionNotVisible(titulo);
  }
}
