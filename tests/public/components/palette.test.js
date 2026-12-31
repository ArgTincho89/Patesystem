/** @jest-environment jsdom */
global.icon = (name) => `<svg data-icon="${name}"></svg>`;
const { $, $$, create, on } = require('../../../public/js/utils/dom.js');
const { normalizeText } = require('../../../public/js/utils/icons.js');
global.$ = $;
global.$$ = $$;
global.create = create;
global.on = on;
global.normalizeText = normalizeText;
global.App = {
  user: { nombre: 'Martin' },
  isDesktop: jest.fn(() => false),
  newTransaction: jest.fn(),
  newTransfer: jest.fn(),
  newGoal: jest.fn(),
  newCategory: jest.fn(),
  togglePrivacy: jest.fn(),
  setExperience: jest.fn(),
  logout: jest.fn()
};
global.Router = { navigate: jest.fn() };
global.Viz = { isPrivate: jest.fn(() => false) };

const Palette = require('../../../public/js/components/palette.js');

describe('Palette component', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    Palette.overlay = null;
    Palette.previousFocus = null;
    jest.clearAllMocks();
    Element.prototype.scrollIntoView = jest.fn();
  });

  test('score gives bonuses for prefix and consecutive matches, -1 when missing', () => {
    expect(Palette.score('', 'Inicio')).toBe(1);
    expect(Palette.score('ini', 'Inicio')).toBeGreaterThan(0);
    expect(Palette.score('zzz', 'Inicio')).toBe(-1);
  });

  test('commands returns an array covering both desktop and mobile variants', () => {
    const mobileCommands = Palette.commands();
    expect(mobileCommands.some(c => c.label === 'Resumen del mes')).toBe(true);
    App.isDesktop.mockReturnValue(true);
    const desktopCommands = Palette.commands();
    expect(desktopCommands.some(c => c.label === 'Analítica del mes')).toBe(true);
  });

  test('open renders the dialog and filters with input', () => {
    Palette.open();
    expect(document.querySelector('.palette-overlay')).not.toBeNull();
    expect(document.querySelectorAll('.palette-item').length).toBeGreaterThan(0);
    Palette.input.value = 'inicio';
    Palette.input.dispatchEvent(new window.Event('input'));
    expect(Palette.results.length).toBeGreaterThan(0);
  });

  test('open twice is a no-op the second time', () => {
    Palette.open();
    const overlay = Palette.overlay;
    Palette.open();
    expect(Palette.overlay).toBe(overlay);
  });

  test('renderList shows an empty state for an unmatched query', () => {
    Palette.open();
    Palette.input.value = 'xyznotfound123';
    Palette.input.dispatchEvent(new window.Event('input'));
    expect(document.querySelector('.palette-empty')).not.toBeNull();
  });

  test('move wraps the active index forward and backward', () => {
    Palette.open();
    const initial = Palette.activeIndex;
    Palette.move(1);
    expect(Palette.activeIndex).toBe((initial + 1) % Palette.results.length);
    Palette.move(-1);
    expect(Palette.activeIndex).toBe(initial);
  });

  test('clicking a palette item runs its command and closes the palette', () => {
    Palette.open();
    document.querySelector('.palette-item').click();
    expect(document.querySelector('.palette-overlay')).toBeNull();
  });

  test('keyboard navigation moves, runs and escapes', () => {
    Palette.open();
    const dialog = document.querySelector('.palette');
    dialog.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    dialog.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    dialog.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    dialog.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(document.querySelector('.palette-overlay')).toBeNull();
  });

  test('Escape closes the palette', () => {
    Palette.open();
    const dialog = document.querySelector('.palette');
    dialog.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(document.querySelector('.palette-overlay')).toBeNull();
  });

  test('clicking the overlay background closes it', () => {
    Palette.open();
    const overlay = document.querySelector('.palette-overlay');
    overlay.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    expect(document.querySelector('.palette-overlay')).toBeNull();
  });

  test('run is a no-op for an undefined command', () => {
    expect(() => Palette.run(undefined)).not.toThrow();
  });

  test('close is a no-op when nothing is open', () => {
    expect(() => Palette.close()).not.toThrow();
  });

  test('init registers a Ctrl/Cmd+K listener that toggles the palette', () => {
    Palette.init();
    document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
    expect(document.querySelector('.palette-overlay')).not.toBeNull();
    document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
    expect(document.querySelector('.palette-overlay')).toBeNull();
  });

  test('init ignores the shortcut when there is no signed-in user', () => {
    Palette.init();
    App.user = null;
    document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
    expect(document.querySelector('.palette-overlay')).toBeNull();
    App.user = { nombre: 'Martin' };
  });
});
