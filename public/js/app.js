const App = {
  user: null,

  // Mobile or desktop layout, chosen on the login screen (same key as before the redesign).
  // Without a stored choice the mobile experience is used, as before the redesign.
  experienceKey: 'pate_experience',

  getExperience() {
    let stored = null;
    try { stored = localStorage.getItem(this.experienceKey); } catch { stored = null; }
    return stored === 'desktop' ? 'desktop' : 'mobile';
  },

  isDesktop() {
    return this.getExperience() === 'desktop';
  },

  applyExperience() {
    const desktop = this.isDesktop();
    const changed = document.body.classList.contains('desktop-mode') !== desktop && (document.body.classList.contains('desktop-mode') || document.body.classList.contains('mobile-mode'));
    document.body.classList.toggle('desktop-mode', desktop);
    document.body.classList.toggle('mobile-mode', !desktop);
    requestAnimationFrame(() => Nav.moveIndicators());
    // Inicio and Resumen arrange the month differently per experience.
    if (changed && ['/home', '/summary'].includes(Router.currentRoute)) Router.handleRoute();
  },

  setExperience(experience) {
    const selected = experience === 'desktop' ? 'desktop' : 'mobile';
    try { localStorage.setItem(this.experienceKey, selected); } catch { /* storage unavailable */ }
    this.applyExperience();
    return selected;
  },

  setSignedIn(signedIn) {
    document.body.classList.toggle('is-signed-in', signedIn);
    if (signedIn) Nav.renderUser();
  },

  async refreshAlertIndicator() {
    if (!this.user) return;
    try {
      const alerts = await API.accounts.alerts();
      const hasAlerts = alerts.length > 0;
      $$('#navbar [data-route="/settings"]').forEach(item => item.classList.toggle('has-alert', hasAlerts));
      $('.dock-more')?.classList.toggle('has-alert', hasAlerts);
    } catch {
      // The alert indicator is non-critical.
    }
  },

  async loadPreferences() {
    try {
      const preferences = await API.accounts.settings();
      localStorage.setItem('pate_app_currency', preferences.appCurrency || 'EUR');
      localStorage.setItem('pate_locale', preferences.locale || 'es-AR');
      localStorage.setItem('pate_timezone', preferences.timezone || 'Europe/Madrid');
    } catch (error) {
      console.warn('No se pudieron cargar las preferencias financieras:', error.message);
    }
  },

  async init() {
    this.registerSW();
    this.applyExperience();
    Motion.observe($('#page-content'));
    Nav.render();
    Palette.init();

    try {
      this.user = await API.auth.me();
      await this.loadPreferences();
      this.setSignedIn(true);
      await this.refreshAlertIndicator();
      if (!window.location.hash || window.location.hash === '#/login') {
        Router.navigate('/home');
      }
    } catch {
      this.user = null;
      this.setSignedIn(false);
      Router.navigate('/login');
    }

    const guard = render => params => {
      if (!this.user) return Router.navigate('/login');
      return render(params);
    };
    Router.register('/login', () => LoginPage.render());
    Router.register('/home', guard(params => HomePage.render(params)));
    // Escritorio has no Resumen page: its content is the Analítica panel in Inicio.
    Router.register('/summary', guard(params => {
      if (!App.isDesktop()) return SummaryPage.render(params);
      window.location.replace(`#/home?${params.month ? `month=${params.month}&` : ''}tab=resumen`);
      return null;
    }));
    Router.register('/estadisticas', guard(params => EstadisticasPage.render(params)));
    Router.register('/goals', guard(() => GoalsPage.render()));
    Router.register('/categories', guard(() => CategoriesPage.render()));
    Router.register('/profile', guard(() => ProfilePage.render()));
    Router.register('/settings', guard(params => SettingsPage.render(params)));
    Router.register('/reset-password', params => LoginPage.renderReset(params));

    Router.init();
  },

  async onSignedIn(user) {
    this.user = user;
    await this.loadPreferences();
    this.setSignedIn(true);
    Router.navigate('/home');
  },

  // Re-render whatever page is on screen after a change made from a global action.
  refreshRoute() {
    return Router.handleRoute();
  },

  newTransaction(options = {}) {
    return TransactionForm.show(() => this.refreshRoute(), null, options);
  },

  async newTransfer() {
    try {
      const [accounts, settings] = await Promise.all([API.accounts.list(), API.accounts.settings()]);
      SettingsPage.accounts = accounts;
      SettingsPage.settings = settings;
      await SettingsPage.showTransferForm(null, () => this.refreshRoute());
    } catch (error) {
      showToast(error.message, 'error');
    }
  },

  async newGoal() {
    if (Router.currentRoute !== '/goals') {
      Router.navigate('/goals');
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    GoalsPage.openCreateModal();
  },

  async newCategory() {
    if (Router.currentRoute !== '/categories') {
      Router.navigate('/categories');
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    const categories = await API.categories.list();
    CategoriesPage.showCreateModal($('#page-content'), categories);
  },

  togglePrivacy() {
    const hidden = !Viz.isPrivate();
    localStorage.setItem('pate_hide_income', String(hidden));
    showToast(hidden ? 'Importes ocultos' : 'Importes visibles');
    this.refreshRoute();
  },

  async logout() {
    try {
      await API.auth.logout();
    } catch (error) {
      showToast(error.message, 'error');
      return;
    }
    this.user = null;
    this.setSignedIn(false);
    Router.navigate('/login');
  },

  registerSW() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js')
        .then(() => {
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            window.location.reload();
          });
        })
        .catch(err => console.warn('SW registration failed:', err));
    }
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());

if (typeof module !== 'undefined' && module.exports) {
  module.exports = App;
}
