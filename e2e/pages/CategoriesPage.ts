import { Page, expect, Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/**
 * Categorías: a quick-create form, one card per parent category with its
 * subcategories as chips, and drag and drop (or menu / Alt + arrows) ordering.
 */
export class CategoriesPage extends BasePage {
  readonly selectors = {
    navbar: 'body.is-signed-in #navbar',
    page: '.page-categories:not(.is-loading)',
    creatorInput: '#new-category-name',
    creatorSubmit: '.cat-creator button[type="submit"]',
    card: '.cat-masonry .cat-card',
    chip: '.cat-masonry .sub-chip',
  };

  constructor(page: Page) {
    super(page);
  }

  async navigate(): Promise<void> {
    await this.goto('/categories');
    await this.page.waitForSelector(this.selectors.navbar, { state: 'attached' });
    await this.page.waitForSelector(this.selectors.creatorInput, { state: 'visible' });
    await this.page.waitForLoadState('networkidle');
  }

  private get modal(): Locator {
    return this.page.locator('.modal-overlay');
  }

  card(name: string): Locator {
    return this.page.locator(`${this.selectors.card}[data-name="${name}"]`);
  }

  private item(name: string): Locator {
    return this.page.locator(`.cat-masonry [data-name="${name}"]`);
  }

  async createCategory(name: string): Promise<void> {
    await this.page.fill(this.selectors.creatorInput, name);
    await this.page.click(this.selectors.creatorSubmit);
    await expect(this.card(name)).toBeVisible();
  }

  async createChildCategory(parentName: string, childName: string): Promise<void> {
    const card = this.card(parentName);
    await card.locator('.sub-add').click();
    const input = card.locator('.sub-edit-input');
    await input.fill(childName);
    await input.press('Enter');
    await expect(this.page.locator(`${this.selectors.chip}[data-name="${childName}"]`)).toBeVisible();
  }

  private async openCardMenu(name: string): Promise<void> {
    await this.card(name).locator('.cat-card-head [aria-haspopup="menu"]').click();
    await expect(this.page.locator('.menu[role="menu"]')).toBeVisible();
  }

  async editCategory(oldName: string, newName: string): Promise<void> {
    await this.openCardMenu(oldName);
    await this.page.getByRole('menuitem', { name: 'Editar nombre y color' }).click();
    await expect(this.modal).toBeVisible();
    await this.modal.locator('input[type="text"]').first().fill(newName);
    await this.modal.locator('button.btn-primary:has-text("Guardar")').click();
    await this.page.waitForSelector('.modal-overlay', { state: 'detached', timeout: 10000 });
  }

  async deleteCategory(name: string): Promise<void> {
    await this.openCardMenu(name);
    await this.page.getByRole('menuitem', { name: 'Eliminar categoría' }).click();
    await expect(this.modal).toBeVisible();
    await this.modal.locator('button.btn-danger:has-text("Eliminar")').click();
    await this.page.waitForSelector('.modal-overlay', { state: 'detached', timeout: 10000 });
  }

  async moveCategoryAfter(name: string): Promise<void> {
    await this.openCardMenu(name);
    await this.page.getByRole('menuitem', { name: 'Mover después' }).click();
  }

  async cardOrder(): Promise<string[]> {
    return this.page.locator(this.selectors.card).evaluateAll(cards => cards.map(card => (card as HTMLElement).dataset.name || ''));
  }

  async expectCategoryVisible(name: string): Promise<void> {
    await expect(this.item(name)).toBeVisible();
  }

  async expectCategoryNotVisible(name: string): Promise<void> {
    await expect(this.item(name)).toHaveCount(0);
  }
}
