import { Given, When, Then } from '@cucumber/cucumber';
import { expect } from '@playwright/test';
import { PateSystemWorld } from '../../support/world';
import { HomePage } from '../../pages/HomePage';
import { formatEuro, today, addMonthsToDate } from '../../fixtures/test-data';

When('creo un ingreso {string} de {float} con clasificación {string}', async function (this: PateSystemWorld, titulo: string, monto: number, clasificacion: string) {
  const homePage = new HomePage(this.page!);
  await homePage.createIncome(titulo, monto, clasificacion as 'A' | 'B' | 'Mixto');
});

When('creo un ingreso {string} de {float} con clasificación {string} y con IVA cero', async function (this: PateSystemWorld, titulo: string, monto: number, clasificacion: string) {
  const homePage = new HomePage(this.page!);
  await homePage.createIncome(titulo, monto, clasificacion as 'A' | 'B' | 'Mixto', { ivaPorcentaje: 0 });
});

When('creo un ingreso {string} de {float} con clasificación {string} desglosado {float} en A y {float} en B', async function (
  this: PateSystemWorld,
  titulo: string,
  monto: number,
  clasificacion: string,
  montoA: number,
  montoB: number
) {
  const homePage = new HomePage(this.page!);
  await homePage.createIncome(titulo, monto, clasificacion as 'A' | 'B' | 'Mixto', { montoA, montoB });
});

When('creo un gasto fijo en {string} llamado {string} por {float}', async function (this: PateSystemWorld, categoria: string, titulo: string, monto: number) {
  const homePage = new HomePage(this.page!);
  await homePage.createExpense(categoria, titulo, monto, today(), 'fijo');
});

When('creo un gasto variable en {string} llamado {string} por {float}', async function (this: PateSystemWorld, categoria: string, titulo: string, monto: number) {
  const homePage = new HomePage(this.page!);
  await homePage.createExpense(categoria, titulo, monto, today(), 'variable');
});

When('creo un gasto en {string} llamado {string} por {float} con comentarios {string}', async function (
  this: PateSystemWorld,
  categoria: string,
  titulo: string,
  monto: number,
  comments: string
) {
  const homePage = new HomePage(this.page!);
  await homePage.createExpense(categoria, titulo, monto, today(), 'variable', comments);
});

When('creo un reembolso en {string} llamado {string} por {float}', async function (this: PateSystemWorld, categoria: string, titulo: string, monto: number) {
  const homePage = new HomePage(this.page!);
  await homePage.createRefund(categoria, titulo, monto, today());
});

When('creo un gasto recurrente mensual en {string} llamado {string} por {float}', async function (this: PateSystemWorld, categoria: string, titulo: string, monto: number) {
  const homePage = new HomePage(this.page!);
  await homePage.createRecurringExpense(categoria, titulo, monto, today(), 'fijo');
});

When('edito la transacción {string} a {string} por {float}', async function (this: PateSystemWorld, titulo: string, nuevoTitulo: string, nuevoMonto: number) {
  const homePage = new HomePage(this.page!);
  await homePage.editTransaction(titulo, nuevoTitulo, nuevoMonto);
});

When('actualizo los comentarios de {string} a {string}', async function (
  this: PateSystemWorld,
  titulo: string,
  comments: string
) {
  const homePage = new HomePage(this.page!);
  await homePage.editTransactionComments(titulo, comments);
});

When('elimino la transacción {string}', async function (this: PateSystemWorld, titulo: string) {
  const homePage = new HomePage(this.page!);
  await homePage.deleteTransaction(titulo);
});

When('navego al mes siguiente', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.navigateMonth('next');
});

When('navego al mes anterior', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.navigateMonth('prev');
});

When('hago clic en el botón de ojo', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.toggleEye();
});

When('abro la pestaña de analítica {string}', async function (this: PateSystemWorld, label: string) {
  const homePage = new HomePage(this.page!);
  await homePage.openAnalyticsTab(label);
});

When('activo nueva transacción desde los controles de inicio', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.openNewTransaction();
});

When('redimensiono el inicio al ancho de escritorio {int}', async function (this: PateSystemWorld, width: number) {
  await this.page!.setViewportSize({ width, height: 900 });
});

When('configuro el inicio en modo escritorio', async function (this: PateSystemWorld) {
  await this.page!.evaluate(() => localStorage.setItem('pate_experience', 'desktop'));
  await this.page!.reload();
  await this.page!.waitForSelector('body.desktop-mode .home-analytics', { state: 'visible' });
});

When('mantengo el modo móvil en viewport {int}', async function (this: PateSystemWorld, width: number) {
  await this.page!.setViewportSize({ width, height: 844 });
  await this.page!.evaluate(() => localStorage.setItem('pate_experience', 'mobile'));
  await this.page!.reload();
  await this.page!.waitForSelector('body.mobile-mode .dock-add', { state: 'visible' });
});

When('abro el selector del mes pasado', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  const names = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const now = new Date();
  const previous = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  if (previous.getFullYear() !== now.getFullYear()) {
    await homePage.openMonthPicker('year');
    await homePage.pickOption(String(previous.getFullYear()));
  }
  await homePage.openMonthPicker('month');
  await homePage.pickOption(names[previous.getMonth()]);
});

Then('el stat {string} muestra {string}', async function (this: PateSystemWorld, label: string, valor: string) {
  const homePage = new HomePage(this.page!);
  await homePage.expectStatContains(label, valor);
});

Then('no veo la transacción {string}', async function (this: PateSystemWorld, titulo: string) {
  const homePage = new HomePage(this.page!);
  await homePage.expectTransactionNotVisible(titulo);
});

Then('los comentarios de {string} se muestran en el detalle y el formulario de edición como {string}', async function (
  this: PateSystemWorld,
  titulo: string,
  comments: string
) {
  const homePage = new HomePage(this.page!);
  await homePage.expectTransactionCommentsInDetailAndEdit(titulo, comments);
});

Then('el tooltip de escritorio de {string} muestra los comentarios {string}', async function (
  this: PateSystemWorld,
  titulo: string,
  comments: string
) {
  const homePage = new HomePage(this.page!);
  await homePage.expectDesktopTransactionCommentTooltip(titulo, comments);
});

Then('el título del mes cambia', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  const label = await homePage.getMonthLabel();
  expect(label).toBeTruthy();
});

Then('el título del mes es {string}', async function (this: PateSystemWorld, monthName: string) {
  const homePage = new HomePage(this.page!);
  await expect.poll(() => homePage.getMonthLabel()).toContain(monthName);
});

Then('los valores de ingresos y ahorro aparecen difuminados', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectValuesBlurred();
});

Then('los valores de ingresos y ahorro no aparecen difuminados', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectValuesNotBlurred();
});

Then('el panel de analítica muestra sus cuatro pestañas', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectAnalyticsPanel();
});

Then('el resultado de analítica {string} muestra {string}', async function (this: PateSystemWorld, label: string, valor: string) {
  const homePage = new HomePage(this.page!);
  await homePage.expectAnalyticsResult(label, valor);
});

Then('la categoría {string} de analítica muestra {string}', async function (this: PateSystemWorld, categoria: string, valor: string) {
  const homePage = new HomePage(this.page!);
  await homePage.expectAnalyticsCategory(categoria, valor);
});

Then('la leyenda {string} de analítica contiene {string}', async function (this: PateSystemWorld, titulo: string, valor: string) {
  const homePage = new HomePage(this.page!);
  await homePage.expectAnalyticsLegend(titulo, valor);
});

Then('el gráfico de distribución se puede explorar con teclado', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectDonutKeyboardAccessible();
});

Then('el acceso de Resumen no aparece en la navegación de escritorio', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectDesktopSummaryNavigationHidden();
});

Then('el selector de mes está centrado y destacado', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectDesktopMonthCenteredAndLarger();
});

Then('las flechas del mes están visibles y no se superponen', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectDesktopMonthArrowsVisibleAndSeparated();
});

Then('el selector muestra mes y año completos sin preposición', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectMonthLabelHasFullMonthAndYear();
});

Then('la página no tiene desbordamiento horizontal', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectNoHorizontalPageOverflow();
});

Then('el tooltip del gráfico {string} muestra un valor en euros', async function (this: PateSystemWorld, label: string) {
  const homePage = new HomePage(this.page!);
  const tooltip = await homePage.hoverChartPoint(label);
  expect(tooltip).toMatch(/(?:[A-Z]{3}\s?\d[\d.,]*|€\s?\d[\d.,]*|\d[\d.,]*\s?€)/);
});

Then('la privacidad indica importes ocultos', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectPrivacyState(true);
});

Then('la privacidad indica importes visibles', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectPrivacyState(false);
});

Then('la pestaña de analítica {string} queda seleccionada', async function (this: PateSystemWorld, label: string) {
  await expect(this.page!.getByRole('tab', { name: label, exact: true })).toHaveAttribute('aria-selected', 'true');
});

Then('el formulario de nueva transacción está abierto', async function (this: PateSystemWorld) {
  await expect(this.page!.locator('.modal-overlay #modal-title')).toContainText('Nueva transacción');
});

Then('el diseño de inicio cabe en el viewport', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectDesktopLayoutWithinViewport();
});

Then('el inicio móvil conserva su estructura', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectMobileHomeStructure();
});

Then('el acceso de Resumen está disponible en la navegación móvil', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectMobileSummaryNavigationAvailable();
});

When('abro Resumen desde la navegación móvil', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.openSummaryFromMobileNavigation();
});

Then('la ruta de Resumen sigue disponible', async function (this: PateSystemWorld) {
  const homePage = new HomePage(this.page!);
  await homePage.expectSummaryRouteAvailable();
});

When('abro la ruta de Resumen en modo escritorio', async function (this: PateSystemWorld) {
  await this.page!.goto('/#/summary');
});

Then('Resumen redirige a la analítica de inicio', async function (this: PateSystemWorld) {
  await expect(this.page!).toHaveURL(/#\/home\?(?:.*&)?tab=resumen/);
  await expect(this.page!.getByRole('tab', { name: 'Resumen', exact: true })).toHaveAttribute('aria-selected', 'true');
});

Given('que existe una transacción {string} de {float} del mes pasado por API en {string}', async function (
  this: PateSystemWorld,
  titulo: string,
  monto: number,
  categoryName: string
) {
  const category = this.createdCategories.get(categoryName);
  if (!category) throw new Error(`Categoría "${categoryName}" no encontrada en el world`);
  const fecha = addMonthsToDate(today(), -1);
  const tx = await this.api!.post('/api/transactions', {
    data: {
      tipo: 'expense',
      titulo,
      monto,
      categoryId: category.id,
      fecha,
      clasificacion: 'variable',
    },
  });
  expect(tx.status()).toBe(201);
  this.createdTransactions.set(titulo, await tx.json());
});
