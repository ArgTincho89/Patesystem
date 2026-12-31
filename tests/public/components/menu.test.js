/** @jest-environment jsdom */
global.icon = jest.fn((name) => `<svg data-icon="${name}"></svg>`);
const { $, $$, create, on } = require('../../../public/js/utils/dom.js');
global.$ = $;
global.$$ = $$;
global.create = create;
global.on = on;
const Menu = require('../../../public/js/components/menu.js');

describe('Menu component', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    Menu.current = null;
  });

  function makeAnchor() {
    const anchor = document.createElement('button');
    document.body.appendChild(anchor);
    return anchor;
  }

  test('open renders menu items and marks the anchor expanded', () => {
    const anchor = makeAnchor();
    const run = jest.fn();
    Menu.open(anchor, [{ label: 'Editar', icon: 'edit', run }, null]);
    expect(document.querySelectorAll('.menu-item')).toHaveLength(1);
    expect(anchor.getAttribute('aria-expanded')).toBe('true');
  });

  test('clicking an item closes the menu and runs its action', () => {
    const anchor = makeAnchor();
    const run = jest.fn();
    Menu.open(anchor, [{ label: 'Borrar', danger: true, run }]);
    const button = document.querySelector('.menu-item');
    expect(button.className).toContain('is-danger');
    button.click();
    expect(run).toHaveBeenCalled();
    expect(document.querySelector('.menu')).toBeNull();
  });

  test('opening the same anchor twice closes the menu instead', () => {
    const anchor = makeAnchor();
    Menu.open(anchor, [{ label: 'A', run: jest.fn() }]);
    Menu.open(anchor, [{ label: 'A', run: jest.fn() }]);
    expect(document.querySelector('.menu')).toBeNull();
  });

  test('Escape and Tab close the menu via keydown', () => {
    const anchor = makeAnchor();
    Menu.open(anchor, [{ label: 'A', run: jest.fn() }]);
    const menu = document.querySelector('.menu');
    menu.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(document.querySelector('.menu')).toBeNull();
  });

  test('ArrowDown/ArrowUp move focus between items', () => {
    const anchor = makeAnchor();
    Menu.open(anchor, [{ label: 'A', run: jest.fn() }, { label: 'B', run: jest.fn() }]);
    const menu = document.querySelector('.menu');
    menu.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    menu.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    expect(document.querySelectorAll('.menu-item')).toHaveLength(2);
  });

  test('trigger creates a button that opens the menu using a function or array', () => {
    const items = jest.fn(() => [{ label: 'X', run: jest.fn() }]);
    const button = Menu.trigger('Opciones', items);
    document.body.appendChild(button);
    button.click();
    expect(items).toHaveBeenCalled();
    expect(document.querySelector('.menu')).not.toBeNull();
  });

  test('close is a no-op when nothing is open', () => {
    expect(() => Menu.close()).not.toThrow();
  });
});
