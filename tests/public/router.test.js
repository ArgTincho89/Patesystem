/** @jest-environment jsdom */

function freshRouter() {
  jest.resetModules();
  global.Motion = { enterScope: jest.fn() };
  global.Viz = { hideTip: jest.fn() };
  global.Nav = { setActive: jest.fn() };
  global.App = { refreshAlertIndicator: jest.fn() };
  global.Menu = undefined;
  global.MonthPicker = undefined;
  window.scrollTo = jest.fn();
  window.location.hash = '';
  return require('../../public/js/router.js');
}

describe('Router', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('register stores a handler by path', () => {
    const Router = freshRouter();
    const handler = jest.fn();
    Router.register('/foo', handler);
    expect(Router.routes['/foo']).toBe(handler);
  });

  test('handleRoute redirects to /home when no handler matches', async () => {
    const Router = freshRouter();
    window.location.hash = '#/unknown';
    await Router.handleRoute();
    expect(window.location.hash).toBe('#/home');
  });

  test('handleRoute parses query params and invokes the matching handler', async () => {
    const Router = freshRouter();
    const handler = jest.fn().mockResolvedValue();
    Router.register('/trends', handler);
    window.location.hash = '#/trends?period=3m&category=food';
    await Router.handleRoute();
    expect(handler).toHaveBeenCalledWith({ period: '3m', category: 'food' });
    expect(Router.currentRoute).toBe('/trends');
    expect(document.body.dataset.route).toBe('trends');
  });

  test('handleRoute logs and swallows handler errors', async () => {
    const Router = freshRouter();
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    Router.register('/boom', () => { throw new Error('bad'); });
    window.location.hash = '#/boom';
    await expect(Router.handleRoute()).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
  });

  test('navigate re-runs the route when already on that hash and ready', async () => {
    const Router = freshRouter();
    const handler = jest.fn().mockResolvedValue();
    Router.register('/same', handler);
    Router.ready = true;
    window.location.hash = '#/same';
    Router.navigate('/same');
    await Promise.resolve();
    expect(handler).toHaveBeenCalled();
  });

  test('navigate changes the hash when different', () => {
    const Router = freshRouter();
    window.location.hash = '#/a';
    Router.navigate('/b');
    expect(window.location.hash).toBe('#/b');
  });

  test('init marks router ready and triggers the initial route', () => {
    const Router = freshRouter();
    Router.register('/login', jest.fn().mockResolvedValue());
    window.location.hash = '#/login';
    Router.init();
    expect(Router.ready).toBe(true);
  });
});
