import { expect, Page } from '@playwright/test';

export class AccountSettingsPage {
  constructor(private readonly page: Page) {}

  /** Opens a route from the sidebar (Escritorio) or from the dock's "Más" sheet (Móvil). */
  async openNavigationRoute(route: string): Promise<void> {
    const side = this.page.locator(`.side [data-route="${route}"]`);
    if (await side.isVisible()) {
      await side.click();
      return;
    }
    const dock = this.page.locator(`.dock [data-route="${route}"]`);
    if (await dock.isVisible()) {
      await dock.click();
      return;
    }
    await this.page.locator('.dock-more').click();
    await this.page.locator(`.sheet [data-route="${route}"]`).click();
  }

  async openFromNavigation(section: 'Cuentas' | 'Avisos' = 'Cuentas'): Promise<void> {
    await this.openNavigationRoute('/settings');
    await expect(this.page.locator('#page-content h1')).toHaveText('Configuración');
    await this.page.locator('.page-settings .tabs .tab').filter({ hasText: section }).click();
    await expect(this.page.locator('.page-settings .tabs .tab.is-active')).toContainText(section);
  }

  private accountRow(name: string) {
    return this.page.locator('.acct-row').filter({ has: this.page.locator('.row-title', { hasText: name }) }).first();
  }

  async expectAccountCard(name: string, currency: string): Promise<void> {
    const row = this.accountRow(name);
    await expect(row).toBeVisible();
    await expect(row).toContainText(currency);
  }

  async expectHomeAccountCards(names: string[]): Promise<void> {
    for (const name of names) {
      const card = this.page.locator('.wallet .wcard').filter({ has: this.page.locator('.wcard-name', { hasText: name }) }).first();
      await expect(card).toBeVisible();
    }
  }

  async createTransfer(fromLabel: string, toLabel: string, sent: number, received: number, date: string): Promise<void> {
    await this.page.getByRole('button', { name: 'Nueva transferencia' }).click();
    const modal = this.page.locator('.modal-overlay');
    await expect(modal.getByRole('heading', { name: 'Transferencia o conversión' })).toBeVisible();
    await modal.locator('#transfer-from').selectOption({ label: fromLabel });
    await modal.locator('#transfer-to').selectOption({ label: toLabel });
    await modal.locator('#transfer-sent').fill(String(sent));
    await modal.locator('#transfer-received').fill(String(received));
    await modal.locator('#transfer-date').fill(date);
    await modal.getByRole('button', { name: 'Guardar movimiento' }).click();
    await expect(modal).toBeHidden();
    await expect(this.page.locator('.transfer-row').first()).toContainText(`${sent}`);
  }

  async expectTransferBalances(eurValue: string, usdValue: string): Promise<void> {
    await expect(this.accountRow('Cuenta principal').locator('.row-amount')).toContainText(eurValue);
    await expect(this.accountRow('USD wallet').locator('.row-amount')).toContainText(usdValue);
  }

  async expectAccountAndAlertAmountsHidden(accountName: string): Promise<void> {
    const alert = this.page.locator('.alert-row').filter({ hasText: accountName }).first();
    await expect(alert).toBeVisible();
    const alertValues = alert.locator('.sensitive-value');
    await expect(alertValues.first()).toHaveText('••••••');
    const allHidden = await alertValues.evaluateAll(elements => elements.every(element => (element as HTMLElement).innerText === '••••••'));
    expect(allHidden).toBe(true);
  }

  async openAccountDetails(accountName: string): Promise<void> {
    await this.accountRow(accountName).getByRole('button', { name: 'Movimientos', exact: true }).click();
    await expect(this.page.locator('.modal-overlay')).toBeVisible();
  }

  async expectAccountDetailsAmountsHidden(): Promise<void> {
    const values = this.page.locator('.modal-overlay [data-public-value]');
    await expect(values).not.toHaveCount(0);
    const allHidden = await values.evaluateAll(elements => elements.every(element => (element as HTMLElement).innerText === '••••••'));
    expect(allHidden).toBe(true);
  }
}
