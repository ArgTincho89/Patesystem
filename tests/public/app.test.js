/** @jest-environment jsdom */
global.icon = (name) => `<svg data-icon="${name}"></svg>`;
const { $, $$, create, on, showToast } = require('../../public/js/utils/dom.js');
global.$ = $;
global.$$ = $$;
global.create = create;
global.on = on;
global.showToast = showToast;

global.Nav = { render: jest.fn(), renderUser: jest.fn(), moveIndicators: jest.fn() };
global.Motion = { observe: jest.fn() };
global.Palette = { init: jest.fn() };
global.Router = {
  currentRoute: null,
  register: jest.fn(),
  init: jest.fn(),
  navigate: jest.fn(),
  handleRoute: jest.fn()
};
global.LoginPage = { render: jest.fn(), renderReset: jest.fn() };
global.HomePage = { render: jest.fn() };
global.SummaryPage = { render: jest.fn() };
global.EstadisticasPage = { render: jest.fn() };
global.GoalsPage = { render: jest.fn(), openCreateModal: jest.fn() };
global.CategoriesPage = { render: jest.fn(), showCreateModal: jest.fn() };
global.ProfilePage = { render: jest.fn() };
global.SettingsPage = { render: jest.fn(), showTransferForm: jest.fn().mockResolvedValue() };
global.TransactionForm = { show: jest.fn() };
global.Viz = { isPrivate: jest.fn(() => false) };
global.API = {
  auth: { me: jest.fn(), logout: jest.fn() },
  accounts: { alerts: jest.fn().mockResolvedValue([]), settings: jest.fn().mockResolvedValue({}), list: jest.fn().mockResolvedValue([]) },
  categories: { list: jest.fn().mockResolvedValue([]) }
};

const App = require('../../public/js/app.js');

describe('App', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="page-content"></div>';
    document.body.className = '';
    window.location.hash = '';
    localStorage.clear();
    jest.clearAllMocks();
    App.user = null;
  });

  test('getExperience defaults to mobile and reflects stored preference', () => {
    expect(App.getExperience()).toBe('mobile');
    localStorage.setItem('pate_experience', 'desktop');
    expect(App.getExperience()).toBe('desktop');
    expect(App.isDesktop()).toBe(true);
  });

  test('setExperience stores the choice and applies the layout classes', () => {
    App.setExperience('desktop');
    expect(document.body.classList.contains('desktop-mode')).toBe(true);
    App.setExperience('mobile');
    expect(document.body.classList.contains('mobile-mode')).toBe(true);
  });

  test('applyExperience re-runs the current route when the layout actually changes', () => {
    document.body.classList.add('mobile-mode');
    Router.currentRoute = '/home';
    App.setExperience('desktop');
    expect(Router.handleRoute).toHaveBeenCalled();
  });

  test('setSignedIn toggles the signed-in class and renders the user on sign-in', () => {
    App.setSignedIn(true);
    expect(document.body.classList.contains('is-signed-in')).toBe(true);
    expect(Nav.renderUser).toHaveBeenCalled();
    App.setSignedIn(false);
    expect(document.body.classList.contains('is-signed-in')).toBe(false);
  });

  test('refreshAlertIndicator is a no-op without a signed-in user', async () => {
    await App.refreshAlertIndicator();
    expect(API.accounts.alerts).not.toHaveBeenCalled();
  });

  test('refreshAlertIndicator toggles has-alert based on pending alerts', async () => {
    App.user = { nombre: 'Martin' };
    API.accounts.alerts.mockResolvedValueOnce([{ id: 1 }]);
    document.getElementById('page-content').innerHTML = '<div id="navbar"><button data-route="/settings"></button><button class="dock-more"></button></div>';
    await App.refreshAlertIndicator();
    expect(document.querySelector('[data-route="/settings"]').classList.contains('has-alert')).toBe(true);
  });

  test('refreshAlertIndicator swallows API errors', async () => {
    App.user = { nombre: 'Martin' };
    API.accounts.alerts.mockRejectedValueOnce(new Error('fail'));
    await expect(App.refreshAlertIndicator()).resolves.toBeUndefined();
  });

  test('loadPreferences stores currency, locale and timezone from the API', async () => {
    API.accounts.settings.mockResolvedValueOnce({ appCurrency: 'USD', locale: 'en-US', timezone: 'UTC' });
    await App.loadPreferences();
    expect(localStorage.getItem('pate_app_currency')).toBe('USD');
    expect(localStorage.getItem('pate_locale')).toBe('en-US');
    expect(localStorage.getItem('pate_timezone')).toBe('UTC');
  });

  test('loadPreferences warns but does not throw when the API fails', async () => {
    const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    API.accounts.settings.mockRejectedValueOnce(new Error('fail'));
    await expect(App.loadPreferences()).resolves.toBeUndefined();
    spy.mockRestore();
  });

  test('init signs the user in and navigates home when authenticated with no route', async () => {
    API.auth.me.mockResolvedValueOnce({ nombre: 'Martin' });
    await App.init();
    expect(App.user).toEqual({ nombre: 'Martin' });
    expect(Router.navigate).toHaveBeenCalledWith('/home');
    expect(Router.register).toHaveBeenCalled();
    expect(Router.init).toHaveBeenCalled();
  });

  test('init redirects to login when not authenticated', async () => {
    API.auth.me.mockRejectedValueOnce(new Error('401'));
    await App.init();
    expect(App.user).toBeNull();
    expect(Router.navigate).toHaveBeenCalledWith('/login');
  });

  test('registered guards redirect unauthenticated users to login', async () => {
    API.auth.me.mockRejectedValueOnce(new Error('401'));
    await App.init();
    const homeHandler = Router.register.mock.calls.find(([path]) => path === '/home')[1];
    App.user = null;
    homeHandler({});
    expect(Router.navigate).toHaveBeenCalledWith('/login');
  });

  test('registered guards call through to the page render when authenticated', async () => {
    API.auth.me.mockResolvedValueOnce({ nombre: 'Martin' });
    await App.init();
    const homeHandler = Router.register.mock.calls.find(([path]) => path === '/home')[1];
    App.user = { nombre: 'Martin' };
    homeHandler({ month: '2024-01' });
    expect(HomePage.render).toHaveBeenCalledWith({ month: '2024-01' });
  });

  test('summary route redirects to home tab on desktop experience instead of rendering SummaryPage', async () => {
    localStorage.setItem('pate_experience', 'desktop');
    API.auth.me.mockResolvedValueOnce({ nombre: 'Martin' });
    await App.init();
    const summaryHandler = Router.register.mock.calls.find(([path]) => path === '/summary')[1];
    App.user = { nombre: 'Martin' };
    expect(() => summaryHandler({})).not.toThrow();
    expect(SummaryPage.render).not.toHaveBeenCalled();
  });

  test('summary route renders SummaryPage directly on mobile experience', async () => {
    API.auth.me.mockResolvedValueOnce({ nombre: 'Martin' });
    await App.init();
    const summaryHandler = Router.register.mock.calls.find(([path]) => path === '/summary')[1];
    App.user = { nombre: 'Martin' };
    summaryHandler({ month: '2024-01' });
    expect(SummaryPage.render).toHaveBeenCalledWith({ month: '2024-01' });
  });

  test('onSignedIn stores the user and navigates home', async () => {
    await App.onSignedIn({ nombre: 'Ana' });
    expect(App.user).toEqual({ nombre: 'Ana' });
    expect(Router.navigate).toHaveBeenCalledWith('/home');
  });

  test('refreshRoute delegates to Router.handleRoute', () => {
    App.refreshRoute();
    expect(Router.handleRoute).toHaveBeenCalled();
  });

  test('newTransaction opens the transaction form', () => {
    App.newTransaction({ foo: 1 });
    expect(TransactionForm.show).toHaveBeenCalled();
  });

  test('newTransfer loads accounts/settings and opens the transfer form', async () => {
    await App.newTransfer();
    expect(SettingsPage.showTransferForm).toHaveBeenCalled();
  });

  test('newTransfer shows a toast on failure', async () => {
    API.accounts.list.mockRejectedValueOnce(new Error('boom'));
    await App.newTransfer();
    expect(document.querySelector('.toast')).not.toBeNull();
  });

  test('newGoal navigates to /goals first when needed, then opens the modal', async () => {
    jest.useFakeTimers();
    Router.currentRoute = '/home';
    const promise = App.newGoal();
    jest.runAllTimers();
    await promise;
    expect(Router.navigate).toHaveBeenCalledWith('/goals');
    expect(GoalsPage.openCreateModal).toHaveBeenCalled();
    jest.useRealTimers();
  });

  test('newGoal opens the modal directly when already on /goals', async () => {
    Router.currentRoute = '/goals';
    await App.newGoal();
    expect(Router.navigate).not.toHaveBeenCalled();
    expect(GoalsPage.openCreateModal).toHaveBeenCalled();
  });

  test('newCategory loads categories and opens the create modal', async () => {
    Router.currentRoute = '/categories';
    await App.newCategory();
    expect(CategoriesPage.showCreateModal).toHaveBeenCalled();
  });

  test('togglePrivacy flips the stored preference and refreshes the route', () => {
    App.togglePrivacy();
    expect(localStorage.getItem('pate_hide_income')).toBe('true');
    expect(Router.handleRoute).toHaveBeenCalled();
  });

  test('logout signs the user out on success', async () => {
    App.user = { nombre: 'Martin' };
    await App.logout();
    expect(App.user).toBeNull();
    expect(Router.navigate).toHaveBeenCalledWith('/login');
  });

  test('logout shows a toast and keeps the session on failure', async () => {
    App.user = { nombre: 'Martin' };
    API.auth.logout.mockRejectedValueOnce(new Error('fail'));
    await App.logout();
    expect(App.user).toEqual({ nombre: 'Martin' });
    expect(document.querySelector('.toast')).not.toBeNull();
  });

  test('registerSW is a no-op when the browser has no serviceWorker support', () => {
    expect(() => App.registerSW()).not.toThrow();
  });
});
