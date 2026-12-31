const Router = {
  routes: {},
  currentRoute: null,

  register(path, handler) {
    this.routes[path] = handler;
  },

  navigate(path) {
    if (this.ready && window.location.hash === `#${path}`) {
      this.handleRoute();
      return;
    }
    window.location.hash = path;
  },

  async handleRoute() {
    const hash = window.location.hash.slice(1) || '/login';
    const [path, queryStr] = hash.split('?');
    const params = {};

    if (queryStr) {
      queryStr.split('&').forEach(pair => {
        const [key, val] = pair.split('=');
        params[decodeURIComponent(key)] = decodeURIComponent(val || '');
      });
    }

    const handler = this.routes[path];
    if (!handler) {
      this.navigate('/home');
      return;
    }

    const changedPage = this.currentRoute !== path;
    Motion.enterScope(path);
    if (typeof Menu !== 'undefined') Menu.close(false);
    if (typeof MonthPicker !== 'undefined') MonthPicker.close(false);
    document.querySelectorAll('.sheet-overlay').forEach(sheet => sheet.remove());
    document.body.dataset.route = path.slice(1);
    Viz.hideTip();
    this.updateNavbar(path);

    try {
      await handler(params);
      this.currentRoute = path;
      if (changedPage) window.scrollTo(0, 0);
    } catch (err) {
      console.error('[Router]', err);
    }
  },

  updateNavbar(path) {
    Nav.setActive(path);
    App?.refreshAlertIndicator?.();
  },

  init() {
    this.ready = true;
    window.addEventListener('hashchange', () => this.handleRoute());
    this.handleRoute();
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Router;
}
