// App chrome: desktop sidebar, mobile floating dock and the "Más" sheet.
const Nav = {
  items: [
    { route: '/home', label: 'Inicio', icon: 'home', dock: true },
    { route: '/summary', label: 'Resumen', icon: 'summary', dock: true, mobileOnly: true },
    { route: '/estadisticas', label: 'Análisis', icon: 'trends', dock: true },
    { route: '/goals', label: 'Metas', icon: 'goals', dock: true },
    { route: '/categories', label: 'Categorías', icon: 'categories' },
    { route: '/settings', label: 'Configuración', icon: 'settings' },
    { route: '/profile', label: 'Perfil', icon: 'profile' }
  ],
  current: null,

  shortcutLabel() {
    return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘ K' : 'Ctrl K';
  },

  render() {
    const root = $('#navbar');
    root.className = 'chrome';
    root.innerHTML = '';

    const side = create('aside', { className: 'side' });
    side.innerHTML = `
      <a class="side-brand" href="#/home" aria-label="PateSystem, ir a inicio">${BRAND_MARK}<span class="wordmark">PateSystem</span></a>
      <button type="button" class="side-search" data-action="palette">
        ${icon('search', 18)}<span>Buscar o ir a</span><kbd>${this.shortcutLabel()}</kbd>
      </button>`;
    const sideNav = create('nav', { className: 'side-nav', 'aria-label': 'Principal' });
    sideNav.appendChild(create('span', { className: 'side-indicator', 'aria-hidden': 'true' }));
    // The sidebar belongs to Escritorio, where Resumen lives inside Inicio (Analítica).
    this.items.filter(item => !item.mobileOnly).forEach(item => sideNav.appendChild(this.navButton(item, 'side-item')));
    side.appendChild(sideNav);
    const newButton = create('button', {
      type: 'button', className: 'btn btn-primary side-new',
      innerHTML: `${icon('plus', 18)}<span>Nueva transacción</span>`
    });
    on(newButton, 'click', () => App.newTransaction());
    side.appendChild(newButton);
    const user = create('button', { type: 'button', className: 'side-user', 'aria-label': 'Abrir perfil' });
    on(user, 'click', () => Router.navigate('/profile'));
    side.appendChild(user);
    on($('[data-action="palette"]', side), 'click', () => Palette.open());

    const dock = create('nav', { className: 'dock', 'aria-label': 'Principal' });
    const bar = create('div', { className: 'dock-bar' });
    bar.appendChild(create('span', { className: 'dock-indicator', 'aria-hidden': 'true' }));
    this.items.filter(item => item.dock).forEach(item => bar.appendChild(this.navButton(item, 'dock-item')));
    const more = create('button', {
      type: 'button', className: 'navbar-item dock-item dock-more',
      innerHTML: `${icon('more', 22)}<span>Más</span>`, 'aria-haspopup': 'dialog'
    });
    on(more, 'click', () => this.openMore());
    bar.appendChild(more);
    dock.appendChild(bar);
    const add = create('button', { type: 'button', className: 'dock-add', 'aria-label': 'Nueva transacción', innerHTML: icon('plus', 24) });
    on(add, 'click', () => App.newTransaction());
    dock.appendChild(add);

    root.append(side, dock);
    this.renderUser();
    // Indicators measure their active item, so re-measure whenever the chrome changes size
    // (including the jump from hidden to visible right after signing in).
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.moveIndicators());
      observer.observe(sideNav);
      observer.observe(bar);
    } else {
      window.addEventListener('resize', () => this.moveIndicators());
    }
  },

  navButton(item, className) {
    const button = create('button', {
      type: 'button',
      className: `navbar-item ${className}`,
      innerHTML: `${icon(item.icon, className === 'dock-item' ? 22 : 20)}<span>${item.label}</span>`
    });
    button.dataset.route = item.route;
    on(button, 'click', () => Router.navigate(item.route));
    return button;
  },

  renderUser() {
    const user = $('.side-user');
    if (!user) return;
    const person = App.user || {};
    const initial = (person.nombre || '?').charAt(0).toUpperCase();
    user.innerHTML = `
      <span class="avatar avatar-sm">${person.photo ? `<img src="${person.photo}" alt="">` : initial}</span>
      <span class="side-user-text"><strong></strong><small></small></span>
      ${icon('chevronRight', 16)}`;
    $('strong', user).textContent = person.nombre || '';
    $('small', user).textContent = person.email || '';
  },

  setActive(path) {
    this.current = path;
    $$('#navbar .navbar-item').forEach(item => {
      const active = item.dataset.route === path;
      item.classList.toggle('active', active);
      if (active) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
    const inDock = this.items.some(item => item.dock && item.route === path);
    $('.dock-more')?.classList.toggle('active', !inDock);
    this.moveIndicators();
  },

  moveIndicators() {
    const sideActive = $('.side-item.active');
    const sideIndicator = $('.side-indicator');
    if (sideIndicator && (!sideActive || sideActive.offsetHeight)) {
      sideIndicator.style.opacity = sideActive ? '1' : '0';
      if (sideActive) sideIndicator.style.transform = `translateY(${sideActive.offsetTop}px)`;
      if (sideActive) sideIndicator.style.height = `${sideActive.offsetHeight}px`;
    }
    const dockActive = $('.dock-item.active');
    const dockIndicator = $('.dock-indicator');
    if (dockIndicator && dockActive && dockActive.offsetWidth) {
      dockIndicator.style.width = `${dockActive.offsetWidth}px`;
      dockIndicator.style.transform = `translateX(${dockActive.offsetLeft}px)`;
    }
  },

  openMore() {
    const overlay = create('div', { className: 'sheet-overlay' });
    const sheet = create('div', { className: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Más opciones', tabindex: '-1' });
    sheet.appendChild(create('span', { className: 'sheet-grip', 'aria-hidden': 'true' }));
    const grid = create('div', { className: 'sheet-grid' });
    const close = () => {
      overlay.classList.add('is-leaving');
      setTimeout(() => overlay.remove(), Viz.reducedMotion() ? 0 : 180);
      document.removeEventListener('keydown', onKey);
    };
    const tile = (label, iconName, action, extra = '') => {
      const button = create('button', { type: 'button', className: `sheet-tile ${extra}`, innerHTML: `${icon(iconName, 22)}<span>${label}</span>` });
      on(button, 'click', () => { close(); action(); });
      grid.appendChild(button);
      return button;
    };
    this.items.filter(item => !item.dock).forEach(item => {
      const button = tile(item.label, item.icon, () => Router.navigate(item.route), this.current === item.route ? 'active' : '');
      button.dataset.route = item.route;
    });
    tile('Buscar o ir a', 'search', () => Palette.open());
    tile('Nueva transferencia', 'transfer', () => App.newTransfer());
    const hidden = Viz.isPrivate();
    tile(hidden ? 'Mostrar importes' : 'Ocultar importes', hidden ? 'eye' : 'eyeOff', () => App.togglePrivacy());
    const desktop = App.isDesktop();
    tile(desktop ? 'Vista móvil' : 'Vista de escritorio', desktop ? 'phone' : 'monitor', () => App.setExperience(desktop ? 'mobile' : 'desktop'));
    sheet.appendChild(grid);
    const logout = create('button', { type: 'button', className: 'sheet-logout', innerHTML: `${icon('logout', 18)}<span>Cerrar sesión</span>` });
    on(logout, 'click', () => { close(); App.logout(); });
    sheet.appendChild(logout);
    overlay.appendChild(sheet);
    on(overlay, 'click', event => { if (event.target === overlay) close(); });
    const onKey = event => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    sheet.focus();
  }
};

function renderNavbar() {
  Nav.render();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Nav, renderNavbar };
}
