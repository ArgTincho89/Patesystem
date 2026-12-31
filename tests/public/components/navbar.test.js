/** @jest-environment jsdom */
global.icon = (name) => `<svg data-icon="${name}"></svg>`;
const { $, $$, create, on } = require('../../../public/js/utils/dom.js');
global.$ = $;
global.$$ = $$;
global.create = create;
global.on = on;
global.BRAND_MARK = '<svg class="brand-mark"></svg>';
global.App = {
  user: { nombre: 'Martin', email: 'm@m.com' },
  newTransaction: jest.fn(),
  newTransfer: jest.fn(),
  togglePrivacy: jest.fn(),
  isDesktop: jest.fn(() => false),
  setExperience: jest.fn(),
  logout: jest.fn()
};
global.Router = { navigate: jest.fn() };
global.Palette = { open: jest.fn() };
global.Viz = { reducedMotion: jest.fn(() => true), isPrivate: jest.fn(() => false) };

const { Nav, renderNavbar } = require('../../../public/js/components/navbar.js');

describe('Nav component', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="navbar"></div>';
    jest.clearAllMocks();
  });

  test('render builds the sidebar and dock', () => {
    renderNavbar();
    expect(document.querySelector('.side')).not.toBeNull();
    expect(document.querySelector('.dock')).not.toBeNull();
    expect(document.querySelectorAll('.side-item').length).toBeGreaterThan(0);
  });

  test('clicking a nav item navigates to its route', () => {
    Nav.render();
    const item = document.querySelector('.side-item');
    item.click();
    expect(Router.navigate).toHaveBeenCalled();
  });

  test('clicking the search button opens the palette', () => {
    Nav.render();
    document.querySelector('[data-action="palette"]').click();
    expect(Palette.open).toHaveBeenCalled();
  });

  test('clicking "Nueva transacción" triggers App.newTransaction', () => {
    Nav.render();
    document.querySelector('.side-new').click();
    expect(App.newTransaction).toHaveBeenCalled();
  });

  test('renderUser shows the initial when there is no photo', () => {
    Nav.render();
    expect(document.querySelector('.side-user').textContent).toContain('Martin');
  });

  test('renderUser is a no-op without a .side-user element', () => {
    document.body.innerHTML = '<div id="navbar"></div>';
    expect(() => Nav.renderUser()).not.toThrow();
  });

  test('setActive marks the matching item active and toggles dock-more', () => {
    Nav.render();
    Nav.setActive('/home');
    const active = document.querySelector('.navbar-item.active');
    expect(active).not.toBeNull();
    expect(active.getAttribute('aria-current')).toBe('page');
  });

  test('setActive marks dock-more active for routes outside the dock', () => {
    Nav.render();
    Nav.setActive('/profile');
    expect(document.querySelector('.dock-more').classList.contains('active')).toBe(true);
  });

  test('openMore renders a sheet with tiles and closes on overlay click', () => {
    Nav.render();
    Nav.current = '/profile';
    Nav.openMore();
    const overlay = document.querySelector('.sheet-overlay');
    expect(overlay).not.toBeNull();
    expect(document.querySelectorAll('.sheet-tile').length).toBeGreaterThan(0);
    overlay.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    expect(overlay.classList.contains('is-leaving')).toBe(true);
  });

  test('openMore logout tile calls App.logout', () => {
    Nav.render();
    Nav.openMore();
    document.querySelector('.sheet-logout').click();
    expect(App.logout).toHaveBeenCalled();
  });

  test('shortcutLabel adapts to the platform', () => {
    const original = Object.getOwnPropertyDescriptor(window.navigator, 'platform');
    Object.defineProperty(window.navigator, 'platform', { value: 'MacIntel', configurable: true });
    expect(Nav.shortcutLabel()).toBe('⌘ K');
    Object.defineProperty(window.navigator, 'platform', { value: 'Win32', configurable: true });
    expect(Nav.shortcutLabel()).toBe('Ctrl K');
    if (original) Object.defineProperty(window.navigator, 'platform', original);
  });
});
